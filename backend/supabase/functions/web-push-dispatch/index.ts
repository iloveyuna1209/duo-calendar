import webpush from "npm:web-push@3.6.7";
import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getServiceClient } from "../_shared/supabase.ts";

/**
 * Web Push Dispatcher for iOS Safari PWA (16.4+), Android Chrome, and Desktop PWAs.
 * Uses W3C Web Push + VAPID (works natively with Apple Push Service web.push.apple.com).
 * Automatically prunes expired 404/410 subscriptions.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Only allow internal service-role calls (from record-action / pair-join / cron)
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const reqAuth = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!serviceKey || reqAuth !== serviceKey) {
      return errorResponse("Unauthorized dispatch call", 401);
    }

    const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY");
    const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY");
    const vapidSubject = Deno.env.get("VAPID_SUBJECT") ?? "mailto:hello@duo-calendar.app";

    if (!vapidPublic || !vapidPrivate) {
      return jsonResponse({ dispatched: 0, skipped: "VAPID keys not configured" });
    }

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

    const {
      target_user_ids,
      title,
      body,
      event_kind,
      tag,
      url = "/",
    } = await req.json();

    if (!Array.isArray(target_user_ids) || target_user_ids.length === 0) {
      return jsonResponse({ dispatched: 0 });
    }

    const supabase = getServiceClient();
    const { data: subs, error: subErr } = await supabase
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .in("user_id", target_user_ids);

    if (subErr) {
      return errorResponse(`Failed to query push_subscriptions: ${subErr.message}`, 500);
    }

    const payload = JSON.stringify({
      title: title || "雙人互動年曆",
      body: body || "夥伴剛剛更新了今日年曆",
      icon: "/icons/icon-192.png",
      badge: "/favicon.png",
      tag: tag || `duo-${event_kind || "update"}`,
      event_kind: event_kind || "update",
      url,
    });

    let sent = 0;
    const staleIds: string[] = [];
    const errors: string[] = [];

    for (const sub of subs ?? []) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload,
          { TTL: 86_400, urgency: "high" },
        );
        sent += 1;
      } catch (err) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(sub.id);
        } else {
          errors.push(`sub ${sub.id}: ${statusCode ?? String(err)}`);
        }
      }
    }

    if (staleIds.length > 0) {
      await supabase.from("push_subscriptions").delete().in("id", staleIds);
    }

    return jsonResponse({
      dispatched: sent,
      total_subscriptions: subs?.length ?? 0,
      pruned_stale: staleIds.length,
      errors,
    });
  } catch (err) {
    return errorResponse(String(err), 500);
  }
});
