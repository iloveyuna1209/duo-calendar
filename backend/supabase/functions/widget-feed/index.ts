import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getServiceClient } from "../_shared/supabase.ts";

function todayInTimezone(tz: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function diffDaysInclusive(startIso: string | null, todayIso: string): number {
  if (!startIso) return 0;
  const s = Date.parse(`${startIso}T00:00:00Z`);
  const t = Date.parse(`${todayIso}T00:00:00Z`);
  if (Number.isNaN(s) || Number.isNaN(t) || t < s) return 0;
  return Math.floor((t - s) / 86_400_000) + 1;
}

const STATUS_LABELS: Record<string, string> = {
  free: "有空",
  busy: "忙碌中",
  event: "活動中",
  studying: "專注中",
  resting: "休息中",
  custom: "自訂",
};

const STATUS_CYCLE = ["free", "busy", "event", "resting"];

/**
 * Widget Direct-Fetch & Micro-Action Endpoint (Free Apple ID / No-App-Group compatible).
 *
 * GET  /widget-feed?code=XXXXXXXX  -> Returns non-private WidgetSnapshot + signed PNG URLs
 * POST /widget-feed                -> Performs 1-Tap AppIntent (poke / cycle_status / switch_view / toggle_task)
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabase = getServiceClient();

    if (req.method === "POST") {
      const body = await req.json();
      const code = String(body.code ?? "").trim().toUpperCase();
      const action = String(body.action ?? "");
      if (!code) return errorResponse("Missing widget sync code", 400);

      const { data: me } = await supabase
        .from("profiles")
        .select("*")
        .eq("widget_sync_code", code)
        .maybeSingle();
      if (!me) return errorResponse("Invalid widget sync code", 404);

      const todayIso = todayInTimezone(me.timezone ?? "Asia/Taipei");

      if (action === "cycle_status") {
        const idx = STATUS_CYCLE.indexOf(me.current_status ?? "free");
        const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
        const expiresAt =
          next === "free" ? null : new Date(Date.now() + 2 * 3600_000).toISOString();
        await supabase
          .from("profiles")
          .update({
            current_status: next,
            status_label: STATUS_LABELS[next],
            status_expires_at: expiresAt,
          })
          .eq("id", me.id);
      } else if (action === "switch_view") {
        const nextView =
          me.widget_view_mode === "dual"
            ? "me"
            : me.widget_view_mode === "me"
            ? "partner"
            : "dual";
        await supabase
          .from("profiles")
          .update({ widget_view_mode: nextView })
          .eq("id", me.id);
      } else if (action === "poke") {
        const { data: membership } = await supabase
          .from("room_members")
          .select("room_id")
          .eq("user_id", me.id)
          .limit(1)
          .maybeSingle();

        if (membership?.room_id) {
          const { data: members } = await supabase
            .from("room_members")
            .select("user_id")
            .eq("room_id", membership.room_id);
          const partner = members?.find((m) => m.user_id !== me.id);
          await supabase.from("interactions").insert({
            room_id: membership.room_id,
            sender_id: me.id,
            receiver_id: partner?.user_id ?? null,
            entry_date: todayIso,
            kind: "poke",
          });
        }
      } else if (action === "toggle_task" && body.task_id) {
        const { data: task } = await supabase
          .from("daily_tasks")
          .select("id, is_done")
          .eq("id", body.task_id)
          .eq("user_id", me.id)
          .maybeSingle();
        if (task) {
          await supabase
            .from("daily_tasks")
            .update({ is_done: !task.is_done })
            .eq("id", task.id);
        }
      }

      return jsonResponse({ ok: true, action });
    }

    // GET snapshot
    const url = new URL(req.url);
    const code = (url.searchParams.get("code") ?? "").trim().toUpperCase();
    if (!code) return errorResponse("Query parameter 'code' is required", 400);

    const { data: me } = await supabase
      .from("profiles")
      .select("*")
      .eq("widget_sync_code", code)
      .maybeSingle();

    if (!me) return errorResponse("Invalid widget sync code", 404);

    const tz = me.timezone ?? "Asia/Taipei";
    const todayIso = todayInTimezone(tz);

    // Check active room & partner
    const { data: membership } = await supabase
      .from("room_members")
      .select("room_id, rooms(*)")
      .eq("user_id", me.id)
      .limit(1)
      .maybeSingle();

    const room = membership?.rooms as unknown as {
      id: string;
      linked_since_date: string | null;
      anchor_timezone: string;
      status: string;
    } | null;

    type PartnerSummary = {
      id: string;
      display_name: string;
      current_status: string;
      status_label: string | null;
      status_expires_at: string | null;
    };

    let partner: PartnerSummary | null = null;

    if (room?.id) {
      const { data: members } = await supabase
        .from("room_members")
        .select("user_id, profiles(id, display_name, current_status, status_label, status_expires_at)")
        .eq("room_id", room.id);

      const other = members?.find((m) => m.user_id !== me.id);
      if (other?.profiles) {
        partner = other.profiles as unknown as PartnerSummary;
      }
    }

    // Fetch today's approved illustration (room-shared or solo)
    let illusQuery = supabase
      .from("daily_illustrations")
      .select("processed_png_url, raw_image_url, quote_text_snapshot")
      .eq("entry_date", todayIso)
      .eq("status", "approved");

    illusQuery = room?.id
      ? illusQuery.eq("room_id", room.id)
      : illusQuery.is("room_id", null).eq("owner_id", me.id);

    const { data: illus } = await illusQuery.maybeSingle();

    // Sign illustration & quote PNG URLs (valid 24 hours so Widget can cache locally)
    let illustrationSignedUrl: string | null = null;
    const illusPath = illus?.processed_png_url ?? illus?.raw_image_url ?? null;
    if (illusPath) {
      const { data: signed } = await supabase.storage
        .from("illustrations")
        .createSignedUrl(illusPath, 86_400);
      illustrationSignedUrl = signed?.signedUrl ?? null;
    }

    let quotePngSignedUrl: string | null = null;
    if (me.latest_quote_png_path) {
      const { data: signed } = await supabase.storage
        .from("illustrations")
        .createSignedUrl(me.latest_quote_png_path, 86_400);
      quotePngSignedUrl = signed?.signedUrl ?? null;
    }

    // Latest partner cheer + today's poke count
    let latestCheerText: string | null = null;
    let latestDoodleUrl: string | null = null;
    let pokeCountToday = 0;

    if (room?.id) {
      const { data: recent } = await supabase
        .from("interactions")
        .select("kind, content, asset_url, sender_id")
        .eq("room_id", room.id)
        .eq("entry_date", todayIso)
        .order("created_at", { ascending: false })
        .limit(20);

      for (const item of recent ?? []) {
        if (item.kind === "poke") pokeCountToday += 1;
        if (!latestCheerText && item.kind === "cheer_text" && item.sender_id !== me.id) {
          latestCheerText = item.content;
        }
        if (!latestDoodleUrl && item.kind === "cheer_doodle" && item.asset_url) {
          const { data: signed } = await supabase.storage
            .from("doodles")
            .createSignedUrl(item.asset_url, 86_400);
          latestDoodleUrl = signed?.signedUrl ?? null;
        }
      }
    }

    // Pinned tasks (max 2 for clean card layout)
    const { data: tasks } = await supabase
      .from("daily_tasks")
      .select("id, title, is_done")
      .eq("user_id", me.id)
      .eq("entry_date", todayIso)
      .eq("is_pinned_widget", true)
      .order("sort_order", { ascending: true })
      .limit(2);

    // Resolve status expiry on read
    const nowMs = Date.now();
    const myExpired =
      me.status_expires_at && Date.parse(me.status_expires_at) <= nowMs;
    const myStatus = myExpired ? "free" : me.current_status;
    const myStatusLabel = myExpired
      ? STATUS_LABELS.free
      : me.status_label ?? STATUS_LABELS[myStatus] ?? "有空";

    const partnerExpired =
      partner?.status_expires_at &&
      Date.parse(partner.status_expires_at) <= nowMs;
    const partnerStatus = partner
      ? partnerExpired
        ? "free"
        : partner.current_status
      : null;
    const partnerStatusLabel = partner
      ? partnerExpired
        ? STATUS_LABELS.free
        : partner.status_label ?? STATUS_LABELS[partnerStatus ?? "free"] ?? "有空"
      : null;

    // Theme tokens (custom bg with simple luminance check, or default paper)
    const bgHex = me.custom_bg_hex ?? "#FDFCF9";
    const r = parseInt(bgHex.slice(1, 3), 16) || 253;
    const g = parseInt(bgHex.slice(3, 5), 16) || 252;
    const b = parseInt(bgHex.slice(5, 7), 16) || 249;
    const isDark = 0.299 * r + 0.587 * g + 0.114 * b < 140;

    return jsonResponse({
      entryDate: todayIso,
      quoteText:
        illus?.quote_text_snapshot ??
        me.latest_quote_text ??
        "慢慢來也沒關係，每一步都在算數。",
      quotePngRelPath: `rendered/quote_${todayIso}.png`,
      quotePngUrl: quotePngSignedUrl,
      illustrationPngRelPath: `illustrations/${todayIso}.png`,
      illustrationUrl: illustrationSignedUrl,
      theme: {
        id: me.custom_bg_hex ? "user_custom" : me.widget_theme_id ?? "default_paper",
        name: me.custom_bg_hex ? "自訂背景" : "極簡手繪白紙",
        bgHex,
        bgGradientEndHex: bgHex,
        inkHex: isDark ? "#F9F7F2" : "#1F1F1F",
        mutedInkHex: isDark ? "#C8C4BC" : "#6E6A63",
        accentHex: isDark ? "#F2C96B" : "#E88D67",
        frameStyle: "none",
        holidayTag: null,
      },
      linkedSinceDate: room?.linked_since_date ?? null,
      linkedDays: diffDaysInclusive(room?.linked_since_date ?? null, todayIso),
      myName: me.display_name ?? "我",
      myStatus,
      myStatusLabel,
      myStatusExpiresAtIso: myExpired ? null : me.status_expires_at,
      partnerName: partner?.display_name ?? null,
      partnerStatus,
      partnerStatusLabel,
      partnerStatusExpiresAtIso: partnerExpired ? null : partner?.status_expires_at ?? null,
      latestCheerText,
      latestDoodleUrl,
      pinnedTasks: (tasks ?? []).map((t) => ({
        id: t.id,
        title: t.title,
        isDone: t.is_done,
      })),
      viewMode: me.widget_view_mode ?? "dual",
      showLunar: me.show_lunar ?? true,
      pokeCountToday,
    });
  } catch (err) {
    return errorResponse(String(err), 500);
  }
});
