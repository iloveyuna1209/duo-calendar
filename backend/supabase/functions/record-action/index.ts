import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getServiceClient, requireAuthUser } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    if (!user) return errorResponse("Unauthorized", 401);

    const body = await req.json();
    const {
      action, // 'update_status' | 'poke' | 'cheer_text' | 'cheer_doodle' | 'approve_illustration'
      room_id,
      entry_date,
      status,
      status_label,
      expires_in_minutes,
      content,
      asset_url,
      illustration_id,
      processed_png_url,
    } = body;

    const supabase = getServiceClient();
    const pushTitle = "雙人互動年曆";
    let pushBody = "對方剛剛更新了年曆";

    if (action === "update_status") {
      const expiresAt =
        typeof expires_in_minutes === "number" && expires_in_minutes > 0
          ? new Date(Date.now() + expires_in_minutes * 60_000).toISOString()
          : null;

      await supabase
        .from("profiles")
        .update({
          current_status: status ?? "free",
          status_label: status_label ?? null,
          status_expires_at: expiresAt,
        })
        .eq("id", user.id);

      pushBody = `狀態切換為：${status_label || status}`;
    } else if (action === "poke" || action === "cheer_text" || action === "cheer_doodle") {
      if (!room_id || !entry_date) {
        return errorResponse("room_id and entry_date are required", 400);
      }

      const { data: members } = await supabase
        .from("room_members")
        .select("user_id")
        .eq("room_id", room_id);

      const isMember = members?.some((m) => m.user_id === user.id);
      if (!isMember) {
        return errorResponse("Forbidden room access", 403);
      }

      const partner = members?.find((m) => m.user_id !== user.id);

      // Turn-taking poke rule: must wait for partner to poke back before poking again
      if (action === "poke") {
        if (!partner) {
          return errorResponse("尚未與夥伴連動，無法戳一下", 400);
        }
        const { data: latestPoke } = await supabase
          .from("interactions")
          .select("id, sender_id, created_at")
          .eq("room_id", room_id)
          .eq("kind", "poke")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (latestPoke && latestPoke.sender_id === user.id) {
          return jsonResponse(
            {
              error: "需要等對方回戳之後才能繼續戳喔！",
              code: "POKE_WAITING_PARTNER",
            },
            409,
          );
        }
      }

      await supabase.from("interactions").insert({
        room_id,
        sender_id: user.id,
        receiver_id: partner?.user_id ?? null,
        entry_date,
        kind: action,
        content: content ?? null,
        asset_url: asset_url ?? null,
      });

      if (action === "poke") pushBody = "輕輕戳了你的角色一下，輪到你回戳囉！";
      if (action === "cheer_text") pushBody = content ?? "傳了一句今日打氣給你";
      if (action === "cheer_doodle") pushBody = "畫了一張手繪便利貼給你！";
    } else if (action === "approve_illustration") {
      if (!illustration_id || !processed_png_url) {
        return errorResponse("illustration_id and processed_png_url required", 400);
      }
      await supabase
        .from("daily_illustrations")
        .update({
          processed_png_url,
          status: "approved",
        })
        .eq("id", illustration_id);

      pushBody = "換上了新的今日專屬插畫！";
    } else {
      return errorResponse(`Unknown action: ${action}`, 400);
    }

    // Fan-out APNs push to room partners (best effort)
    if (room_id) {
      const { data: members } = await supabase
        .from("room_members")
        .select("user_id")
        .eq("room_id", room_id);

      const targetUserIds = (members ?? [])
        .map((m) => m.user_id)
        .filter((id) => id !== user.id);

      if (targetUserIds.length > 0) {
        const fnUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/apns-dispatch`;
        await fetch(fnUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({
            target_user_ids: targetUserIds,
            title: pushTitle,
            body: pushBody,
            event_kind: action,
            room_id,
            entry_date,
          }),
        }).catch(() => {});
      }
    }

    return jsonResponse({ ok: true, action });
  } catch (err) {
    return errorResponse(String(err), 500);
  }
});
