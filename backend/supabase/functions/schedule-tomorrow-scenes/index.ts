import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { removeOuterWhiteFromImage } from "../_shared/cutout.ts";
import { isWinterSolsticeIso, resolveLunarHolidayTag } from "../_shared/lunar.ts";
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
  getServiceClient,
  requireAuthUser,
} from "../_shared/supabase.ts";

/**
 * Nightly Scheduled Edge Function: Pre-generates tomorrow's independent solo illustration
 * for each user.
 *
 * Architecture:
 * - Even when two users are linked, each user's calendar, virtual character, daily quote,
 *   and daily illustration remain independent.
 * - Runs the day before (e.g. 22:00 Asia/Taipei via GitHub Actions cron or pg_cron).
 * - For each user:
 *   1. Resolves tomorrow's holiday/birthday/custom anniversaries (personal + room).
 *   2. Deterministically selects tomorrow's random quote seeded by (dateIso + userId).
 *   3. Generates 1 solo hand-drawn mascot illustration using ONLY that user's character sheet.
 *   4. Applies 4-edge BFS exterior-white Flood-Fill transparent PNG cutout automatically.
 *   5. Saves directly as status = 'approved' (illustration_variant = 'solo').
 */

const DIRECTOR_MODEL =
  Deno.env.get("GEMINI_DIRECTOR_MODEL") ?? "gemini-3.8-flash";
const IMAGE_MODEL =
  Deno.env.get("GEMINI_IMAGE_MODEL") ?? "gemini-3-pro-image";

const FALLBACK_QUOTES = [
  "慢慢來也沒關係，每一步都在算數。",
  "今天的你已經很努力了，記得拍拍自己。",
  "微風會把疲憊吹散，留下剛剛好的溫柔。",
  "不必等大事發生，今天的一口熱茶就值得慶祝。",
  "把心放輕一點，好運才擠得進來。",
  "有你在的日子，連陰天都像套了暖色濾鏡。",
];

const FIXED_GREGORIAN_HOLIDAYS: Array<{ month: number; day: number; tag: string }> = [
  { month: 1, day: 1, tag: "new_year" },
  { month: 2, day: 14, tag: "valentines" },
  { month: 10, day: 31, tag: "halloween" },
  { month: 12, day: 25, tag: "christmas" },
];

function getTomorrowIso(timezone = "Asia/Taipei"): string {
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(tomorrow);
  const y = parts.find((p) => p.type === "year")?.value ?? String(tomorrow.getUTCFullYear());
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function sameMonthDayIso(dateIso: string, targetIso?: string | null): boolean {
  if (!targetIso) return false;
  return dateIso.slice(5, 10) === targetIso.slice(5, 10);
}

function deterministicHash(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isoToEpochDay(dateIso: string): number {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return 0;
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/**
 * Anti-repeat quote picker:
 * 1. Filters out quotes already shown to this user in recent history (last 90 days for general,
 *    or previous years for seasonal).
 * 2. Uses a deterministic seeded Fisher-Yates cycle permutation so the entire bank is traversed
 *    before repeating.
 */
function pickQuote(
  quotes: Array<{ id?: string; category: string; text: string; holiday_tag: string | null }>,
  dateIso: string,
  holidayTag: string | null,
  userId: string,
  recentQuoteTexts: Set<string>,
  quoteStyle?: string | null,
): { id: string | null; text: string } {
  if (holidayTag) {
    const seasonalAll = quotes.filter((q) => q.holiday_tag === holidayTag);
    if (seasonalAll.length > 0) {
      const fresh = seasonalAll.filter((q) => !recentQuoteTexts.has(q.text));
      const candidates = fresh.length > 0 ? fresh : seasonalAll;
      const [y, m, d] = dateIso.split("-").map(Number);
      const yearNum = y || 2026;
      const dayOfYear =
        y && m && d
          ? Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86_400_000)
          : 0;
      const order = candidates.map((_, idx) => idx);
      const rng = mulberry32(deterministicHash(`seasonal:${userId}:${holidayTag}`));
      for (let i = order.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      const picked = candidates[order[Math.abs(yearNum + dayOfYear) % order.length]];
      return { id: picked.id ?? null, text: picked.text };
    }
  }

  const preferredCategory = quoteStyle === "pun" ? "pun" : "motivation_warm";
  const styledAll = quotes.filter((q) => q.category === preferredCategory);
  const generalAll =
    styledAll.length > 0 ? styledAll : quotes.filter((q) => q.category !== "seasonal");
  if (generalAll.length > 0) {
    // Stable seeded ring permutation per user & quote style guarantees max spacing (pool.length days)
    // even across cycle boundaries; recentQuoteTexts guard covers pool edits.
    const epochDay = Math.max(0, isoToEpochDay(dateIso));
    const posInCycle = epochDay % generalAll.length;
    const order = generalAll.map((_, idx) => idx);
    const rng = mulberry32(deterministicHash(`ring:${userId}:${preferredCategory}`));
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    // Walk forward from posInCycle until finding a quote not in recentQuoteTexts
    for (let step = 0; step < order.length; step += 1) {
      const candidate = generalAll[order[(posInCycle + step) % order.length]];
      if (!recentQuoteTexts.has(candidate.text)) {
        return { id: candidate.id ?? null, text: candidate.text };
      }
    }
    const fallbackPicked = generalAll[order[posInCycle]];
    return { id: fallbackPicked.id ?? null, text: fallbackPicked.text };
  }

  const fallback =
    FALLBACK_QUOTES[deterministicHash(`${dateIso}:${userId}`) % FALLBACK_QUOTES.length];
  return { id: null, text: fallback };
}

function resolveHolidayTag(params: {
  dateIso: string;
  anniversaries: Array<{ anniversary_date: string }>;
  birthday: string | null | undefined;
}): string | null {
  const { dateIso, anniversaries, birthday } = params;
  if (anniversaries.some((a) => sameMonthDayIso(dateIso, a.anniversary_date))) {
    return "anniversary";
  }
  if (sameMonthDayIso(dateIso, birthday)) {
    return "birthday";
  }
  const month = Number(dateIso.slice(5, 7));
  const day = Number(dateIso.slice(8, 10));
  const fixed = FIXED_GREGORIAN_HOLIDAYS.find((h) => h.month === month && h.day === day);
  if (fixed) return fixed.tag;
  if (isWinterSolsticeIso(dateIso)) return "winter_solstice";
  return resolveLunarHolidayTag(dateIso);
}

async function buildSoloSceneScript(
  apiKey: string,
  quoteText: string,
  holidayTag: string | null,
  characterPromptDesc: string | null,
  quoteStyle?: string | null,
): Promise<string> {
  const toneHint =
    !holidayTag && quoteStyle === "pun"
      ? "Playful, deadpan, relatable humorous vibe matching the witty office/life quote (still cute and charming)."
      : "Warm, gentle, cozy encouraging vibe.";

  const userNotesBlock = characterPromptDesc?.trim()
    ? `- User character notes (HIGHEST PRIORITY — strictly obey all keep/exclude instructions): "${characterPromptDesc.trim()}"`
    : `- User character notes: none (keep the character's exact existing appearance and headgear from the reference sheet untouched)`;

  const directorPrompt = `
You are an illustration art director for a cozy hand-drawn desk calendar.
Convert the following Traditional Chinese quote into ONE vivid, detailed, adorable visual scene description in English (110 to 145 words).

Inputs:
- Quote: "${quoteText}"
- Tone: ${toneHint}
- Holiday tag: ${holidayTag ?? "none"}
- Cast: ONE cute solo mascot character (strictly following the provided character reference image)
${userNotesBlock}

Strict Rules:
1. Keep the exact airy, charming hand-drawn notebook doodle feeling — do NOT create a heavy solid floor island, enclosed room background, or framed diorama base.
2. Preserve the mascot's existing signature appearance and headgear from the reference image; do NOT replace or remove its hat/ears/accessories unless explicitly excluded in User character notes.
3. Enrich the storytelling through expressive body posture, nuanced facial micro-expressions, tiny accessory/clothing textures (like knit stitches or soft creases), and 4-6 thoughtfully arranged small hand-drawn props and delicate floating accents (steam wisps, tiny sparkles, petals, or festive tokens) that echo the quote's emotional story.
4. If holiday tag is present, weave charming festive props naturally into the character's action and surrounding sparse accents.
5. NEVER include any text, letters, numbers, speech bubble words, or signs with writing.
6. Keep the composition centered with generous pure solid white background margin on all four sides so it cutouts cleanly as a transparent sticker.
Output ONLY the English scene description.
`.trim();

  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${DIRECTOR_MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: directorPrompt }] }],
          generationConfig: { temperature: 0.85, maxOutputTokens: 2048 },
        }),
      },
    );
    if (resp.ok) {
      const data = await resp.json();
      const parts = (data?.candidates?.[0]?.content?.parts ?? []) as Array<{
        text?: string;
        thought?: boolean;
      }>;
      const text = parts
        .filter((p) => !p.thought && typeof p.text === "string")
        .map((p) => p.text)
        .join("")
        .trim();
      if (text.length >= 25) return text;
    }
  } catch {
    // fallback script below
  }

  const holidayNote = holidayTag ? ` with subtle ${holidayTag} festive props` : "";
  return `One cute hand-drawn mascot character enjoying a cozy encouraging moment with a warm drink and tiny sparkles${holidayNote}, centered on pure white background.`;
}

async function generateAndStoreSoloTransparentScene(params: {
  supabase: ReturnType<typeof getServiceClient>;
  apiKey: string;
  entryDate: string;
  ownerId: string;
  quoteId: string | null;
  quoteText: string;
  holidayTag: string | null;
  quoteStyle?: string | null;
  sheetPath: string | null;
  characterPromptDesc: string | null;
  forceOverwrite?: boolean;
  dryRun?: boolean;
}): Promise<{
  skipped?: boolean;
  path?: string;
  signedPreviewUrl?: string | null;
  promptScript?: string;
  quoteText?: string;
  thoughtImagesSkipped?: number;
  error?: string;
}> {
  const {
    supabase,
    apiKey,
    entryDate,
    ownerId,
    quoteId,
    quoteText,
    holidayTag,
    quoteStyle,
    sheetPath,
    characterPromptDesc,
    forceOverwrite = false,
    dryRun = false,
  } = params;

  // Idempotency check (bypassed when forceOverwrite or dryRun)
  const { data: existing } = dryRun
    ? { data: null }
    : await supabase
        .from("daily_illustrations")
        .select("id, status, processed_png_url")
        .eq("entry_date", entryDate)
        .eq("owner_id", ownerId)
        .eq("illustration_variant", "solo")
        .maybeSingle();

  if (!dryRun && !forceOverwrite && existing && existing.status === "approved" && existing.processed_png_url) {
    return { skipped: true, path: existing.processed_png_url };
  }

  // Download user's personal character sheet if available
  const refParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];
  if (sheetPath) {
    const { data: blob } = await supabase.storage.from("avatars").download(sheetPath);
    if (blob) {
      refParts.push({
        inlineData: {
          mimeType: "image/png",
          data: encodeBytesToBase64(new Uint8Array(await blob.arrayBuffer())),
        },
      });
    }
  }

  const sceneScript = await buildSoloSceneScript(
    apiKey,
    quoteText,
    holidayTag,
    characterPromptDesc,
    quoteStyle,
  );

  const userTraitOverride = characterPromptDesc?.trim()
    ? `\n- User Character Notes (HIGHEST PRIORITY — strictly obey all keep/exclude instructions): ${characterPromptDesc.trim()}`
    : "";

  const finalImagePrompt = `
Create a charming hand-drawn calendar vignette illustration of ONE solo character strictly matching the provided reference character sheet.
Scene: ${sceneScript}

Character Identity & Reference-Locking Rules:
- Strictly preserve the EXACT character design, body silhouette, facial style, proportions, and ALL signature headgear/accessories drawn on the reference character sheet (do NOT omit or alter any hat, cap, ears, glasses, or markings already shown on the reference character, unless explicitly excluded in User Character Notes below).${userTraitOverride}

Style & Technical Constraints:
- Consistent crisp black felt-tip ink outlines with delicate hand-drawn line details, charming cozy notebook doodle aesthetic.
- Soft white character fills with sparse, tasteful low-saturation warm pastel accents (no heavy background fills or solid diorama bases).
- Isolated centered composition on a PURE SOLID WHITE background (#FFFFFF) with generous clean margins on all four sides.
- ABSOLUTELY NO TEXT, NO LETTERS, NO NUMBERS, NO CHINESE CHARACTERS, NO SIGNATURES, NO WATERMARKS, NO BORDERS.
`.trim();

  const genResp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${IMAGE_MODEL}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [...refParts, { text: finalImagePrompt }] }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig: {
            aspectRatio: "1:1",
            imageSize: "1K",
          },
        },
      }),
    },
  );

  if (!genResp.ok) {
    return { error: `Gemini error ${genResp.status}: ${await genResp.text()}` };
  }

  const genPayload = await genResp.json();
  const outParts = (genPayload?.candidates?.[0]?.content?.parts ?? []) as Array<{
    thought?: boolean;
    inlineData?: { mimeType?: string; data?: string };
  }>;
  const thoughtImagesSkipped = outParts.filter(
    (p) => p.thought && p.inlineData?.data,
  ).length;
  const finalImageParts = outParts.filter(
    (p) => !p.thought && p.inlineData?.data,
  );
  const imgPart = finalImageParts[finalImageParts.length - 1];
  if (!imgPart?.inlineData?.data) {
    return { error: "Gemini returned empty non-thought image payload" };
  }

  const rawBytes = decodeBase64ToBytes(imgPart.inlineData.data);

  // Automatic exterior-white Flood-Fill transparent cutout (handles JPEG & PNG from Gemini)
  let processedBytes = rawBytes;
  let cutoutApplied = false;
  try {
    processedBytes = removeOuterWhiteFromImage(rawBytes, {
      whiteThreshold: 232,
      softFeatherRange: 20,
      cropPadding: 12,
    });
    cutoutApplied = true;
  } catch (cutoutErr) {
    console.error("Cutout failed, falling back to raw image:", cutoutErr);
  }

  const rawExt = imgPart.inlineData.mimeType === "image/jpeg" ? "jpg" : "png";
  const rawContentType = imgPart.inlineData.mimeType || "image/png";
  const rawPath = `solo/${ownerId}/${entryDate}_raw_${Date.now()}.${rawExt}`;
  const processedPath = `solo/${ownerId}/${entryDate}_cutout_${Date.now()}.png`;

  if (dryRun) {
    const previewPath = `tmp_preview/${ownerId}_${entryDate}_${Date.now()}.png`;
    const { error: previewUpErr } = await supabase.storage
      .from("illustrations")
      .upload(previewPath, processedBytes, {
        contentType: cutoutApplied ? "image/png" : rawContentType,
        upsert: true,
      });
    if (previewUpErr) return { error: `Preview upload error: ${previewUpErr.message}` };
    const { data: signed } = await supabase.storage
      .from("illustrations")
      .createSignedUrl(previewPath, 600);
    return {
      path: previewPath,
      signedPreviewUrl: signed?.signedUrl ?? null,
      promptScript: sceneScript,
      quoteText,
      thoughtImagesSkipped,
    };
  }

  await supabase.storage
    .from("illustrations")
    .upload(rawPath, rawBytes, { contentType: rawContentType, upsert: true });

  const { error: upErr } = await supabase.storage
    .from("illustrations")
    .upload(processedPath, processedBytes, {
      contentType: cutoutApplied ? "image/png" : rawContentType,
      upsert: true,
    });
  if (upErr) return { error: `Storage upload error: ${upErr.message}` };

  if (existing?.id) {
    await supabase
      .from("daily_illustrations")
      .update({
        quote_id: quoteId,
        quote_text_snapshot: quoteText,
        holiday_tag: holidayTag,
        prompt_script: sceneScript,
        raw_image_url: rawPath,
        processed_png_url: processedPath,
        status: "approved",
        model_used: IMAGE_MODEL,
      })
      .eq("id", existing.id);
  } else {
    const { error: insErr } = await supabase.from("daily_illustrations").insert({
      room_id: null,
      owner_id: ownerId,
      entry_date: entryDate,
      illustration_variant: "solo",
      quote_id: quoteId,
      quote_text_snapshot: quoteText,
      holiday_tag: holidayTag,
      prompt_script: sceneScript,
      raw_image_url: rawPath,
      processed_png_url: processedPath,
      status: "approved",
      reroll_count: 0,
      model_used: IMAGE_MODEL,
    });
    if (insErr) return { error: `DB insert error: ${insErr.message}` };
  }

  return { path: processedPath };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    // empty body ok
  }

  const cronSecret = Deno.env.get("CRON_SECRET");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const reqCronHeader = req.headers.get("x-cron-secret");
  const reqAuth = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");

  const isCronAuthorized =
    Boolean(cronSecret && reqCronHeader === cronSecret) ||
    Boolean(serviceKey && reqAuth === serviceKey);

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return errorResponse("GEMINI_API_KEY not configured", 500);

  const supabase = getServiceClient();

  // Path A: Authenticated user-initiated manual reroll for TOMORROW (strictly capped at 1/day)
  if (!isCronAuthorized && body?.action === "reroll_tomorrow") {
    const authUser = await requireAuthUser(req);
    if (!authUser) {
      return errorResponse("請先登入後再重繪明日插畫", 401);
    }

    const entryDate = getTomorrowIso("Asia/Taipei");
    const { data: existing } = await supabase
      .from("daily_illustrations")
      .select("id, status, reroll_count, quote_text_snapshot")
      .eq("owner_id", authUser.id)
      .eq("entry_date", entryDate)
      .eq("illustration_variant", "solo")
      .maybeSingle();

    if (!existing || existing.status !== "approved") {
      return errorResponse(
        "明日插畫尚未排程繪製，已套用新設定，將於今晚 22:00 自動生成！",
        400,
      );
    }

    // Atomic conditional claim: guarantees concurrent clicks can NEVER exceed 1 reroll/day
    const { data: claimed, error: claimErr } = await supabase
      .from("daily_illustrations")
      .update({ reroll_count: 1 })
      .eq("id", existing.id)
      .eq("owner_id", authUser.id)
      .lt("reroll_count", 1)
      .select("id")
      .maybeSingle();

    if (claimErr) {
      return errorResponse(`重繪鎖定失敗：${claimErr.message}`, 500);
    }
    if (!claimed) {
      return errorResponse(
        "今日的明日插畫重繪額度（1 次）已用完，本次設定將於後天起自動生效。",
        429,
      );
    }

    try {
      const [{ data: profile }, { data: quotesData }, { data: memberships }, { data: personalAnnivs }] =
        await Promise.all([
          supabase
            .from("profiles")
            .select("id, birthday, quote_style, character_sheet_url, raw_cutout_url, character_prompt_desc")
            .eq("id", authUser.id)
            .single(),
          supabase
            .from("quotes")
            .select("id, category, text, holiday_tag")
            .eq("is_active", true)
            .order("text", { ascending: true }),
          supabase
            .from("room_members")
            .select("room_id, rooms(id, status, anniversary_date)")
            .eq("user_id", authUser.id),
          supabase
            .from("room_anniversaries")
            .select("anniversary_date")
            .eq("owner_id", authUser.id),
        ]);

      if (!profile) {
        throw new Error("找不到使用者個人資料");
      }

      const activeRoom = (memberships ?? [])
        .map(
          (m) =>
            m.rooms as unknown as {
              id: string;
              status: string;
              anniversary_date: string | null;
            } | null,
        )
        .find((r) => r && r.status !== "archived");

      const roomAnnivs = activeRoom
        ? (
            await supabase
              .from("room_anniversaries")
              .select("anniversary_date")
              .eq("room_id", activeRoom.id)
          ).data ?? []
        : [];

      const allAnnivs = [
        ...(personalAnnivs ?? []),
        ...roomAnnivs,
        ...(activeRoom?.anniversary_date
          ? [{ anniversary_date: activeRoom.anniversary_date }]
          : []),
      ];

      const holidayTag = resolveHolidayTag({
        dateIso: entryDate,
        anniversaries: allAnnivs,
        birthday: profile.birthday,
      });

      const [{ data: recentIllus }, seasonalHistoryRes] = await Promise.all([
        supabase
          .from("daily_illustrations")
          .select("quote_text_snapshot")
          .eq("owner_id", profile.id)
          .neq("entry_date", entryDate)
          .order("entry_date", { ascending: false })
          .limit(180),
        holidayTag
          ? supabase
              .from("daily_illustrations")
              .select("quote_text_snapshot")
              .eq("owner_id", profile.id)
              .eq("holiday_tag", holidayTag)
              .neq("entry_date", entryDate)
              .order("entry_date", { ascending: false })
              .limit(6)
          : Promise.resolve({ data: [] as Array<{ quote_text_snapshot: string | null }> }),
      ]);

      const recentQuoteTexts = new Set<string>(
        [...(recentIllus ?? []), ...(seasonalHistoryRes.data ?? [])]
          .map((r) => r.quote_text_snapshot)
          .filter((t): t is string => Boolean(t)),
      );
      if (existing.quote_text_snapshot) {
        recentQuoteTexts.add(existing.quote_text_snapshot);
      }

      const pickedQuote = pickQuote(
        quotesData ?? [],
        entryDate,
        holidayTag,
        profile.id,
        recentQuoteTexts,
        profile.quote_style,
      );
      const sheetPath = profile.character_sheet_url ?? profile.raw_cutout_url;

      const soloRes = await generateAndStoreSoloTransparentScene({
        supabase,
        apiKey,
        entryDate,
        ownerId: profile.id,
        quoteId: pickedQuote.id,
        quoteText: pickedQuote.text,
        holidayTag,
        quoteStyle: profile.quote_style,
        sheetPath,
        characterPromptDesc: profile.character_prompt_desc ?? null,
        forceOverwrite: true,
      });

      if (soloRes.error) {
        throw new Error(soloRes.error);
      }

      const resolvedCategory = holidayTag
        ? "seasonal"
        : profile.quote_style === "pun"
          ? "pun"
          : "motivation_warm";

      return jsonResponse({
        ok: true,
        entry_date: entryDate,
        quote_text: pickedQuote.text,
        holiday_tag: holidayTag,
        quote_category: resolvedCategory,
        reroll_count: 1,
      });
    } catch (err) {
      // Roll back claimed quota on transient generation failure so user doesn't lose their 1 attempt
      await supabase
        .from("daily_illustrations")
        .update({ reroll_count: 0 })
        .eq("id", existing.id)
        .eq("owner_id", authUser.id);
      return errorResponse(
        `明日插畫重繪失敗，已返還今日重繪次數：${err instanceof Error ? err.message : String(err)}`,
        500,
      );
    }
  }

  // Path B: Cron / Service-Role scheduled batch execution
  if (!isCronAuthorized) {
    return errorResponse("Unauthorized scheduler request", 401);
  }

  let targetDateOverride: string | null = null;
  let targetUserId: string | null = null;
  let forceOverwrite = false;
  let dryRun = false;
  let quoteTextOverride: string | null = null;
  if (typeof body?.entry_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.entry_date)) {
    targetDateOverride = body.entry_date;
  }
  if (typeof body?.user_id === "string" && body.user_id.trim().length > 0) {
    targetUserId = body.user_id.trim();
  }
  if (body?.force_overwrite === true) {
    forceOverwrite = true;
  }
  if (body?.dry_run === true) {
    dryRun = true;
  }
  if (typeof body?.quote_text_override === "string" && body.quote_text_override.trim().length > 0) {
    quoteTextOverride = body.quote_text_override.trim();
  }
  if (typeof body?.cleanup_preview_path === "string" && body.cleanup_preview_path.startsWith("tmp_preview/")) {
    await supabase.storage.from("illustrations").remove([body.cleanup_preview_path]);
    return jsonResponse({ cleaned: true, path: body.cleanup_preview_path });
  }

  const entryDate = targetDateOverride ?? getTomorrowIso("Asia/Taipei");

  const { data: quotesData } = await supabase
    .from("quotes")
    .select("id, category, text, holiday_tag")
    .eq("is_active", true)
    .order("text", { ascending: true });
  const quotesPool = quotesData ?? [];

  const summary = {
    entry_date: entryDate,
    model_used: IMAGE_MODEL,
    dry_run: dryRun,
    solo_generated: 0,
    skipped: 0,
    previews: [] as Array<{
      owner_id: string;
      path?: string;
      signed_preview_url?: string | null;
      prompt_script?: string;
      quote_text?: string;
      thought_images_skipped?: number;
    }>,
    errors: [] as string[],
  };

  // Fetch either the single requested user (on character creation) or all users (nightly cron)
  let profilesQuery = supabase
    .from("profiles")
    .select("id, birthday, quote_style, character_sheet_url, raw_cutout_url, character_prompt_desc");
  if (targetUserId) {
    profilesQuery = profilesQuery.eq("id", targetUserId);
  }
  const { data: allProfiles } = await profilesQuery;

  for (const profile of allProfiles ?? []) {
    // Gather user's personal anniversaries + active room's anniversaries (if linked)
    const { data: memberships } = await supabase
      .from("room_members")
      .select("room_id, rooms(id, status, anniversary_date)")
      .eq("user_id", profile.id);

    const activeRoom = (memberships ?? [])
      .map((m) => m.rooms as unknown as { id: string; status: string; anniversary_date: string | null } | null)
      .find((r) => r && r.status !== "archived");

    const { data: personalAnnivs } = await supabase
      .from("room_anniversaries")
      .select("anniversary_date")
      .eq("owner_id", profile.id);

    const roomAnnivs = activeRoom
      ? (
        await supabase
          .from("room_anniversaries")
          .select("anniversary_date")
          .eq("room_id", activeRoom.id)
      ).data ?? []
      : [];

    const allAnnivs = [
      ...(personalAnnivs ?? []),
      ...roomAnnivs,
      ...(activeRoom?.anniversary_date ? [{ anniversary_date: activeRoom.anniversary_date }] : []),
    ];

    const holidayTag = resolveHolidayTag({
      dateIso: entryDate,
      anniversaries: allAnnivs,
      birthday: profile.birthday,
    });

    // Fetch this user's recently used quotes:
    // - Last 180 general entries to prevent short-term repeats
    // - If today is a holiday, also fetch the last 6 uses of THIS holiday_tag across all years
    //   so multi-anniversary days (>180 days apart) and consecutive years never repeat.
    const [{ data: recentIllus }, seasonalHistoryRes] = await Promise.all([
      supabase
        .from("daily_illustrations")
        .select("quote_text_snapshot")
        .eq("owner_id", profile.id)
        .neq("entry_date", entryDate)
        .order("entry_date", { ascending: false })
        .limit(180),
      holidayTag
        ? supabase
            .from("daily_illustrations")
            .select("quote_text_snapshot")
            .eq("owner_id", profile.id)
            .eq("holiday_tag", holidayTag)
            .neq("entry_date", entryDate)
            .order("entry_date", { ascending: false })
            .limit(6)
        : Promise.resolve({ data: [] as Array<{ quote_text_snapshot: string | null }> }),
    ]);

    const recentQuoteTexts = new Set<string>(
      [...(recentIllus ?? []), ...(seasonalHistoryRes.data ?? [])]
        .map((r) => r.quote_text_snapshot)
        .filter((t): t is string => Boolean(t)),
    );

    const pickedQuote = quoteTextOverride
      ? { id: null, text: quoteTextOverride }
      : pickQuote(
          quotesPool,
          entryDate,
          holidayTag,
          profile.id,
          recentQuoteTexts,
          profile.quote_style,
        );
    const sheetPath = profile.character_sheet_url ?? profile.raw_cutout_url;

    const soloRes = await generateAndStoreSoloTransparentScene({
      supabase,
      apiKey,
      entryDate,
      ownerId: profile.id,
      quoteId: pickedQuote.id,
      quoteText: pickedQuote.text,
      holidayTag,
      quoteStyle: profile.quote_style,
      sheetPath,
      characterPromptDesc: profile.character_prompt_desc ?? null,
      forceOverwrite,
      dryRun,
    });

    if (soloRes.skipped) summary.skipped += 1;
    else if (soloRes.error) summary.errors.push(`user ${profile.id}: ${soloRes.error}`);
    else {
      summary.solo_generated += 1;
      if (dryRun) {
        summary.previews.push({
          owner_id: profile.id,
          path: soloRes.path,
          signed_preview_url: soloRes.signedPreviewUrl,
          prompt_script: soloRes.promptScript,
          quote_text: soloRes.quoteText,
          thought_images_skipped: soloRes.thoughtImagesSkipped,
        });
      }
    }
  }

  return jsonResponse(summary);
});
