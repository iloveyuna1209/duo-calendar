import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getServiceClient, requireAuthUser } from "../_shared/supabase.ts";

async function dispatchWebPush(params: {
  targetUserIds: string[];
  title: string;
  body: string;
  eventKind: string;
  tag?: string;
  url?: string;
}): Promise<{ dispatched?: number; errors?: string[] } | null> {
  if (params.targetUserIds.length === 0) return null;
  const fnUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/web-push-dispatch`;
  try {
    const resp = await fetch(fnUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
      },
      body: JSON.stringify({
        target_user_ids: params.targetUserIds,
        title: params.title,
        body: params.body,
        event_kind: params.eventKind,
        tag: params.tag ?? `duo-${params.eventKind}`,
        url: params.url ?? "/",
      }),
    });
    if (resp.ok) return await resp.json();
  } catch (err) {
    console.warn("web-push-dispatch error:", err);
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    if (!user) return errorResponse("Unauthorized", 401);

    const body = await req.json();
    const {
      action, // 'update_status' | 'poke' | 'cheer_text' | 'cheer_doodle' | 'daily_win' | 'daily_entry' | 'approve_illustration' | 'test_push'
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

    const { data: senderProfile } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle();
    const senderName = senderProfile?.display_name || "夥伴";

    // Self test push (lets users verify iOS PWA push right inside Settings)
    if (action === "test_push") {
      const result = await dispatchWebPush({
        targetUserIds: [user.id],
        title: "雙人互動年曆 · 通知測試",
        body: "推播設定成功！之後對方戳你、換狀態或分享小事都會即時通知你。",
        eventKind: "test_push",
        tag: `duo-test-${Date.now()}`,
      });
      return jsonResponse({ ok: true, action, push: result });
    }

    let pushTitle = "雙人互動年曆";
    let pushBody = `${senderName} 剛剛更新了年曆`;
    let pushTag = `duo-${action}`;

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

      pushTitle = `${senderName} 切換了狀態`;
      pushBody = `現在狀態：${status_label || status || "有空"}`;
      pushTag = "duo-status";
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

      if (action === "poke") {
        pushTitle = `${senderName} 戳了你一下！`;
        pushBody = "快打開年曆回戳一下吧";
        pushTag = `duo-poke-${Date.now()}`;
      } else if (action === "cheer_text") {
        pushTitle = `收到 ${senderName} 的打氣便利貼`;
        pushBody = content ? String(content).slice(0, 80) : "傳了一句今日打氣給你";
        pushTag = `duo-cheer-${Date.now()}`;
      } else {
        pushTitle = `收到 ${senderName} 的手繪便利貼`;
        pushBody = content ? String(content).slice(0, 80) : "畫了一張手繪便利貼給你！";
        pushTag = `duo-cheer-${Date.now()}`;
      }
    } else if (action === "daily_win") {
      if (!room_id) return jsonResponse({ ok: true, action });
      const { data: members } = await supabase
        .from("room_members")
        .select("user_id")
        .eq("room_id", room_id);
      if (!members?.some((m) => m.user_id === user.id)) {
        return errorResponse("Forbidden room access", 403);
      }
      pushTitle = `${senderName} 完成了今日小事`;
      pushBody = content ? String(content).slice(0, 80) : "分享了一件今天做到的事！";
      pushTag = `duo-win-${Date.now()}`;
    } else if (action === "daily_entry") {
      if (!room_id) return jsonResponse({ ok: true, action });
      const { data: members } = await supabase
        .from("room_members")
        .select("user_id")
        .eq("room_id", room_id);
      if (!members?.some((m) => m.user_id === user.id)) {
        return errorResponse("Forbidden room access", 403);
      }
      pushTitle = `${senderName} 記錄了今日心情小記`;
      pushBody = content ? String(content).slice(0, 100) : "寫下了今天的點滴，來看看吧！";
      pushTag = "duo-entry";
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

      pushTitle = `${senderName} 更新了今日插畫`;
      pushBody = "快來看看新的手繪日常吧！";
    } else {
      return errorResponse(`Unknown action: ${action}`, 400);
    }

    // Fan-out Web Push (iOS Safari PWA / Android / Desktop) to room partners
    if (room_id) {
      const { data: members } = await supabase
        .from("room_members")
        .select("user_id")
        .eq("room_id", room_id);

      const targetUserIds = (members ?? [])
        .map((m) => m.user_id)
        .filter((id) => id !== user.id);

      if (targetUserIds.length > 0) {
        await dispatchWebPush({
          targetUserIds,
          title: pushTitle,
          body: pushBody,
          eventKind: action,
          tag: pushTag,
        });
      }
    }

    return jsonResponse({ ok: true, action });
  } catch (err) {
    return errorResponse(String(err), 500);
  }
});
