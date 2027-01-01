import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { removeOuterWhiteFromImage } from "../_shared/cutout.ts";
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
  getServiceClient,
  requireAuthUser,
} from "../_shared/supabase.ts";

const SHEET_MODEL =
  Deno.env.get("GEMINI_SHEET_MODEL") ?? "gemini-3-pro-image";

function todayInTimezone(timezone = "Asia/Taipei"): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

const CHARACTER_SHEET_PROMPT = `
Convert the subject in the reference photo into a super-cute hand-drawn ink doodle mascot character sheet.
Requirements:
- Style: clean black hand-drawn felt-tip pen outlines, soft rounded chubby proportions (similar to cozy Taiwanese / Japanese desk calendar doodle mascots), soft white fill with tasteful low-saturation pastel accent colors preserving recognizable traits of the subject.
- Layout: pure solid white background (#FFFFFF), showing 2 clear views side by side (front view on left, slight 3/4 happy view on right) with generous white margin.
- If user character notes specify traits or accessories to KEEP or EXCLUDE (e.g., keep only the mascot body and remove glasses/bags/clothes from the photo), strictly follow those notes with highest priority.
- STRICTLY NO TEXT, NO LETTERS, NO NUMBERS, NO LABELS, NO WATERMARKS, NO FRAMES.
`.trim();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    if (!user) return errorResponse("Unauthorized", 401);

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) return errorResponse("GEMINI_API_KEY not configured", 500);

    const { raw_cutout_path, character_prompt_desc } = await req.json();
    if (!raw_cutout_path) {
      return errorResponse("raw_cutout_path is required", 400);
    }

    const supabase = getServiceClient();
    const { data: blob, error: dlErr } = await supabase.storage
      .from("avatars")
      .download(raw_cutout_path);

    if (dlErr || !blob) {
      return errorResponse(`Failed to download raw cutout: ${dlErr?.message}`, 404);
    }

    const rawBytes = new Uint8Array(await blob.arrayBuffer());
    const rawB64 = encodeBytesToBase64(rawBytes);

    const promptText = character_prompt_desc?.trim()
      ? `${CHARACTER_SHEET_PROMPT}\nUser character notes (HIGHEST PRIORITY — strictly obey all keep/exclude instructions): ${character_prompt_desc.trim()}`
      : CHARACTER_SHEET_PROMPT;

    const geminiResp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${SHEET_MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { inlineData: { mimeType: "image/png", data: rawB64 } },
                { text: promptText },
              ],
            },
          ],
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

    if (!geminiResp.ok) {
      const errText = await geminiResp.text();
      return errorResponse(`Gemini API error: ${errText}`, 502);
    }

    const payload = await geminiResp.json();
    const parts = (payload?.candidates?.[0]?.content?.parts ?? []) as Array<{
      thought?: boolean;
      inlineData?: { data?: string };
    }>;
    const finalImageParts = parts.filter((p) => !p.thought && p.inlineData?.data);
    const imgPart = finalImageParts[finalImageParts.length - 1];
    if (!imgPart?.inlineData?.data) {
      return errorResponse("Gemini returned no image data", 502);
    }

    const rawSheetBytes = decodeBase64ToBytes(imgPart.inlineData.data);
    let sheetBytes = rawSheetBytes;
    try {
      sheetBytes = removeOuterWhiteFromImage(rawSheetBytes, {
        whiteThreshold: 232,
        softFeatherRange: 20,
        cropPadding: 12,
      });
    } catch (cutoutErr) {
      console.error("Character sheet cutout fallback:", cutoutErr);
    }
    const sheetPath = `${user.id}/character_sheet_${Date.now()}.png`;

    const { error: uploadErr } = await supabase.storage
      .from("avatars")
      .upload(sheetPath, sheetBytes, {
        contentType: "image/png",
        upsert: true,
      });

    if (uploadErr) {
      return errorResponse(`Upload failed: ${uploadErr.message}`, 500);
    }

    await supabase
      .from("profiles")
      .update({
        raw_cutout_url: raw_cutout_path,
        character_sheet_url: sheetPath,
        character_prompt_desc: character_prompt_desc ?? null,
      })
      .eq("id", user.id);

    // Immediately generate today's solo transparent illustration so new/updated characters appear right away
    let todaySceneGenerated = false;
    try {
      const { data: userProfile } = await supabase
        .from("profiles")
        .select("timezone")
        .eq("id", user.id)
        .maybeSingle();
      const todayIso = todayInTimezone(userProfile?.timezone || "Asia/Taipei");
      const fnUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/schedule-tomorrow-scenes`;
      const sceneResp = await fetch(fnUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        },
        body: JSON.stringify({
          entry_date: todayIso,
          user_id: user.id,
          force_overwrite: true,
        }),
      });
      todaySceneGenerated = sceneResp.ok;
    } catch (sceneErr) {
      console.warn("Auto-generate today scene skipped:", sceneErr);
    }

    const { data: signed } = await supabase.storage
      .from("avatars")
      .createSignedUrl(sheetPath, 3600);

    return jsonResponse({
      character_sheet_path: sheetPath,
      signed_url: signed?.signedUrl ?? null,
      model_used: SHEET_MODEL,
      today_scene_generated: todaySceneGenerated,
    });
  } catch (err) {
    return errorResponse(String(err), 500);
  }
});
