import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
  getServiceClient,
  requireAuthUser,
} from "../_shared/supabase.ts";

const DIRECTOR_MODEL =
  Deno.env.get("GEMINI_DIRECTOR_MODEL") ?? "gemini-3.8-flash";
const IMAGE_MODEL =
  Deno.env.get("GEMINI_IMAGE_MODEL") ?? "gemini-nano-banana-3";
const MAX_DAILY_REROLLS = Number(Deno.env.get("MAX_DAILY_REROLLS") ?? "3");

interface GenerateDailyRequest {
  entry_date: string; // YYYY-MM-DD
  quote_id?: string;
  quote_text: string;
  holiday_tag?: string | null;
  room_id?: string | null;
  is_reroll?: boolean;
}

async function buildSceneScript(
  apiKey: string,
  quoteText: string,
  holidayTag: string | null | undefined,
  isDual: boolean,
): Promise<string> {
  const directorPrompt = `
You are an illustration art director for a cozy minimalist hand-drawn desk calendar widget.
Convert the following Traditional Chinese quote into ONE short, concrete, adorable visual scene description in English (max 65 words).

Inputs:
- Quote: "${quoteText}"
- Holiday tag: ${holidayTag ?? "none"}
- Cast: ${isDual ? "TWO cute mascot characters interacting warmly together (Character A from reference image 1 and Character B from reference image 2)" : "ONE cute mascot character (from reference image 1)"}

Strict Rules:
1. Describe concrete poses, facial expressions, and 2-4 charming hand-drawn props (e.g., curved desk, warm mug, honey jar, cozy blanket, umbrella, tiny stars).
2. If holiday tag is present, weave subtle festive props naturally into the scene.
3. NEVER include any text, letters, numbers, speech bubble words, or signs with writing.
4. Keep the scene centered with generous clean white background margin so it looks like a minimalist sticker illustration.
Output ONLY the English scene description.
`.trim();

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${DIRECTOR_MODEL}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: directorPrompt }] }],
        generationConfig: { temperature: 0.85, maxOutputTokens: 8192 },
      }),
    },
  );

  if (!resp.ok) {
    // Graceful fallback if director call fails
    const holidayNote = holidayTag ? ` with subtle ${holidayTag} festive props` : "";
    return isDual
      ? `Two cute hand-drawn mascot characters sitting happily side by side at a simple curved table sharing a warm moment${holidayNote}, tiny sparkles above, centered on pure white background.`
      : `One cute hand-drawn mascot character enjoying a cozy encouraging moment with a warm drink and tiny sparkles${holidayNote}, centered on pure white background.`;
  }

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
  return (
    (text.length >= 25 ? text : null) ??
    "Cute hand-drawn mascot character in a cozy minimalist scene on pure white background."
  );
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    if (!user) return errorResponse("Unauthorized", 401);

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) return errorResponse("GEMINI_API_KEY not configured", 500);

    const body = (await req.json()) as GenerateDailyRequest;
    if (!body.entry_date || !body.quote_text) {
      return errorResponse("entry_date and quote_text are required", 400);
    }

    const supabase = getServiceClient();

    // Verify room membership & fetch character sheets (1 for solo, up to 2 for dual)
    let roomId: string | null = null;
    const sheetPaths: string[] = [];

    if (body.room_id) {
      const { data: members } = await supabase
        .from("room_members")
        .select("user_id, profiles(character_sheet_url, raw_cutout_url)")
        .eq("room_id", body.room_id);

      const isMember = members?.some((m) => m.user_id === user.id);
      if (!isMember) return errorResponse("Forbidden room access", 403);

      roomId = body.room_id;
      for (const m of members ?? []) {
        const profile = m.profiles as unknown as {
          character_sheet_url?: string | null;
          raw_cutout_url?: string | null;
        } | null;
        const path = profile?.character_sheet_url ?? profile?.raw_cutout_url;
        if (path) sheetPaths.push(path);
      }
    } else {
      const { data: me } = await supabase
        .from("profiles")
        .select("character_sheet_url, raw_cutout_url")
        .eq("id", user.id)
        .single();
      const path = me?.character_sheet_url ?? me?.raw_cutout_url;
      if (path) sheetPaths.push(path);
    }

    // Check existing record & enforce reroll cap
    let existingQuery = supabase
      .from("daily_illustrations")
      .select("id, reroll_count")
      .eq("entry_date", body.entry_date);

    existingQuery = roomId
      ? existingQuery.eq("room_id", roomId)
      : existingQuery.is("room_id", null).eq("owner_id", user.id);

    const { data: existing } = await existingQuery.maybeSingle();
    const nextRerollCount = existing
      ? body.is_reroll
        ? existing.reroll_count + 1
        : existing.reroll_count
      : 0;

    if (existing && body.is_reroll && existing.reroll_count >= MAX_DAILY_REROLLS) {
      return errorResponse(
        `Daily reroll limit reached (${MAX_DAILY_REROLLS})`,
        429,
      );
    }

    // Download reference character sheets
    const refParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];
    for (const p of sheetPaths.slice(0, 2)) {
      const { data: blob } = await supabase.storage.from("avatars").download(p);
      if (blob) {
        refParts.push({
          inlineData: {
            mimeType: "image/png",
            data: encodeBytesToBase64(new Uint8Array(await blob.arrayBuffer())),
          },
        });
      }
    }

    const isDual = refParts.length >= 2 || Boolean(roomId);
    const sceneScript = await buildSceneScript(
      apiKey,
      body.quote_text,
      body.holiday_tag,
      isDual,
    );

    const finalImagePrompt = `
Create a minimalist hand-drawn calendar vignette illustration based strictly on the character reference image(s).
Scene: ${sceneScript}

Style & Technical Constraints:
- Consistent crisp black felt-tip ink outlines, charming hand-drawn cozy notebook doodle aesthetic.
- Soft white character fills with only sparse, low-saturation warm pastel accents (like light honey yellow, muted blush, or soft sage).
- Isolated centered composition on a PURE SOLID WHITE background (#FFFFFF) with generous clean margins on all four sides (nothing cut off at the edges).
- ABSOLUTELY NO TEXT, NO LETTERS, NO NUMBERS, NO CHINESE CHARACTERS, NO SIGNATURES, NO WATERMARKS, NO BORDERS.
`.trim();

    const genResp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${IMAGE_MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [...refParts, { text: finalImagePrompt }],
            },
          ],
          generationConfig: {
            responseModalities: ["IMAGE"],
          },
        }),
      },
    );

    if (!genResp.ok) {
      const errText = await genResp.text();
      return errorResponse(`Gemini image generation failed: ${errText}`, 502);
    }

    const genPayload = await genResp.json();
    const outParts = genPayload?.candidates?.[0]?.content?.parts ?? [];
    const imgPart = outParts.find(
      (p: { inlineData?: { data?: string } }) => p.inlineData?.data,
    );
    if (!imgPart?.inlineData?.data) {
      return errorResponse("Gemini returned empty image payload", 502);
    }

    const rawBytes = decodeBase64ToBytes(imgPart.inlineData.data);
    const scopeDir = roomId ? `rooms/${roomId}` : `solo/${user.id}`;
    const rawPath = `${scopeDir}/${body.entry_date}_raw_${Date.now()}.png`;

    const { error: upErr } = await supabase.storage
      .from("illustrations")
      .upload(rawPath, rawBytes, {
        contentType: "image/png",
        upsert: true,
      });
    if (upErr) return errorResponse(`Storage upload error: ${upErr.message}`, 500);

    // Upsert draft illustration (App Studio runs flood-fill cutout & user approves)
    let savedId = existing?.id;
    if (existing) {
      await supabase
        .from("daily_illustrations")
        .update({
          quote_id: body.quote_id ?? null,
          quote_text_snapshot: body.quote_text,
          holiday_tag: body.holiday_tag ?? null,
          prompt_script: sceneScript,
          raw_image_url: rawPath,
          status: "draft",
          reroll_count: nextRerollCount,
          model_used: IMAGE_MODEL,
        })
        .eq("id", existing.id);
    } else {
      const { data: inserted, error: insErr } = await supabase
        .from("daily_illustrations")
        .insert({
          room_id: roomId,
          owner_id: user.id,
          entry_date: body.entry_date,
          quote_id: body.quote_id ?? null,
          quote_text_snapshot: body.quote_text,
          holiday_tag: body.holiday_tag ?? null,
          prompt_script: sceneScript,
          raw_image_url: rawPath,
          status: "draft",
          reroll_count: 0,
          model_used: IMAGE_MODEL,
        })
        .select("id")
        .single();
      if (insErr) return errorResponse(`DB insert error: ${insErr.message}`, 500);
      savedId = inserted.id;
    }

    const { data: signed } = await supabase.storage
      .from("illustrations")
      .createSignedUrl(rawPath, 3600);

    return jsonResponse({
      id: savedId,
      raw_image_path: rawPath,
      signed_url: signed?.signedUrl ?? null,
      prompt_script: sceneScript,
      reroll_count: nextRerollCount,
      rerolls_remaining: Math.max(0, MAX_DAILY_REROLLS - nextRerollCount),
      model_used: IMAGE_MODEL,
      director_model: DIRECTOR_MODEL,
    });
  } catch (err) {
    return errorResponse(String(err), 500);
  }
});
