import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import {
  formatLunarIsoTraditional,
  isWinterSolsticeIso,
  resolveLunarHolidayTag,
} from "../_shared/lunar.ts";
import { getServiceClient } from "../_shared/supabase.ts";

const DEFAULT_APP_URL = "https://duo-calendar-two.vercel.app";

const STATUS_LABELS: Record<string, string> = {
  free: "有空",
  busy: "忙碌中",
  event: "活動中",
  studying: "專注中",
  resting: "休息中",
  custom: "自訂",
};

const STATUS_COLORS: Record<string, string> = {
  free: "#4E9F6E",
  busy: "#D96B43",
  event: "#D98A3E",
  studying: "#5878B8",
  resting: "#8A6BB8",
  custom: "#C95B7B",
};

const STATUS_CYCLE = ["free", "busy", "event", "resting"];

const WEEKDAYS_ZH = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
const MONTHS_SHORT = [
  "JAN.", "FEB.", "MAR.", "APR.", "MAY.", "JUN.",
  "JUL.", "AUG.", "SEP.", "OCT.", "NOV.", "DEC.",
];

const HOLIDAY_THEME_MAP: Record<
  string,
  { name: string; bgHex: string; inkHex: string; mutedInkHex: string; accentHex: string }
> = {
  anniversary: { name: "專屬紀念日", bgHex: "#FFF2F4", inkHex: "#3A1F28", mutedInkHex: "#825B67", accentHex: "#D95D7E" },
  birthday: { name: "生日快樂", bgHex: "#FFF8EB", inkHex: "#2E2318", mutedInkHex: "#7D6A54", accentHex: "#E07A5F" },
  new_year: { name: "元旦晨光", bgHex: "#FFF8EB", inkHex: "#2C241B", mutedInkHex: "#7A6855", accentHex: "#D96B43" },
  lunar_new_year: { name: "農曆新年", bgHex: "#FFF0EC", inkHex: "#4A1815", mutedInkHex: "#8C4A45", accentHex: "#C93B32" },
  valentines: { name: "情人節", bgHex: "#FFF1F4", inkHex: "#3A1F28", mutedInkHex: "#855A68", accentHex: "#D95D7E" },
  dragon_boat: { name: "端午安康", bgHex: "#F1F7F1", inkHex: "#1F3325", mutedInkHex: "#597361", accentHex: "#4A8B5C" },
  mid_autumn: { name: "中秋月夜", bgHex: "#232B42", inkHex: "#F9F7F2", mutedInkHex: "#B9C0D4", accentHex: "#F2C96B" },
  halloween: { name: "萬聖節", bgHex: "#2C2438", inkHex: "#FAF5EE", mutedInkHex: "#C2B6CF", accentHex: "#EB8A3E" },
  winter_solstice: { name: "冬至暖湯圓", bgHex: "#FFF5EC", inkHex: "#382218", mutedInkHex: "#805C4B", accentHex: "#D46A43" },
  christmas: { name: "聖誕暖冬", bgHex: "#F2F6F1", inkHex: "#1E3024", mutedInkHex: "#566E5E", accentHex: "#C44536" },
};

function todayInTimezone(tz: string): {
  iso: string;
  monthShort: string;
  dayNumber: string;
  weekdayZh: string;
} {
  let safeTz = tz || "Asia/Taipei";
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
  } catch {
    safeTz = "Asia/Taipei";
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
  }

  const y = Number(parts.find((p) => p.type === "year")?.value ?? "2027");
  const m = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const d = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  const utcDate = new Date(Date.UTC(y, m - 1, d));

  return {
    iso: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    monthShort: MONTHS_SHORT[(m - 1 + 12) % 12],
    dayNumber: String(d).padStart(2, "0"),
    weekdayZh: WEEKDAYS_ZH[utcDate.getUTCDay()],
  };
}

function diffDaysInclusive(startIso: string | null, todayIso: string): number {
  if (!startIso) return 0;
  const s = Date.parse(`${startIso}T00:00:00Z`);
  const t = Date.parse(`${todayIso}T00:00:00Z`);
  if (Number.isNaN(s) || Number.isNaN(t) || t < s) return 0;
  return Math.floor((t - s) / 86_400_000) + 1;
}

function sameMonthDayIso(dateIso: string, targetIso?: string | null): boolean {
  if (!targetIso || targetIso.length < 10) return false;
  return dateIso.slice(5, 10) === targetIso.slice(5, 10);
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
  if (month === 1 && day === 1) return "new_year";
  if (month === 2 && day === 14) return "valentines";
  if (month === 10 && day === 31) return "halloween";
  if (month === 12 && day === 25) return "christmas";
  if (isWinterSolsticeIso(dateIso)) return "winter_solstice";
  return resolveLunarHolidayTag(dateIso);
}

function resolveContrastColors(bgHexInput: string | null | undefined, fallbackHex: string) {
  const bgHex =
    bgHexInput && /^#[0-9A-Fa-f]{6}$/.test(bgHexInput) ? bgHexInput.toUpperCase() : fallbackHex;
  const r = parseInt(bgHex.slice(1, 3), 16) || 246;
  const g = parseInt(bgHex.slice(3, 5), 16) || 243;
  const b = parseInt(bgHex.slice(5, 7), 16) || 236;
  const isDark = 0.299 * r + 0.587 * g + 0.114 * b < 140;
  return {
    bgHex,
    inkHex: isDark ? "#F9F7F2" : "#1F1F1F",
    mutedInkHex: isDark ? "#C8C4BC" : "#6E6A63",
    accentHex: isDark ? "#F2C96B" : "#E88D67",
    isDark,
  };
}

function resolveCardColors(customBgHex: string | null | undefined, holidayTag: string | null) {
  if (holidayTag && HOLIDAY_THEME_MAP[holidayTag]) {
    const t = HOLIDAY_THEME_MAP[holidayTag];
    return {
      bgHex: t.bgHex,
      inkHex: t.inkHex,
      mutedInkHex: t.mutedInkHex,
      accentHex: t.accentHex,
      holidayLabel: t.name,
    };
  }
  const c = resolveContrastColors(customBgHex, "#FDFCF9");
  return {
    bgHex: c.bgHex,
    inkHex: c.inkHex,
    mutedInkHex: c.mutedInkHex,
    accentHex: c.accentHex,
    holidayLabel: null,
  };
}

function resolveStatus(profile: {
  current_status?: string | null;
  status_label?: string | null;
  status_expires_at?: string | null;
}) {
  const nowMs = Date.now();
  const expired = Boolean(
    profile.status_expires_at && Date.parse(profile.status_expires_at) <= nowMs,
  );
  const code = expired ? "free" : (profile.current_status ?? "free");
  const label = expired
    ? STATUS_LABELS.free
    : profile.status_label || STATUS_LABELS[code] || STATUS_LABELS.free;
  return {
    status: code,
    statusLabel: label,
    statusColorHex: STATUS_COLORS[code] ?? STATUS_COLORS.free,
    statusExpiresAtIso: expired ? null : (profile.status_expires_at ?? null),
  };
}

/**
 * Widget Direct-Fetch & Micro-Action Endpoint (Scriptable iOS Widget & iOS Shortcuts compatible).
 *
 * GET  /widget-feed?code=XXXXXXXX  -> Returns independent solo snapshots for me (+ partner if linked)
 * POST /widget-feed                -> Optional 1-Tap iOS Shortcut micro-actions (cycle_status / poke / switch_view)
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

      const today = todayInTimezone(me.timezone ?? "Asia/Taipei");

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
        return jsonResponse({ ok: true, action, status: next, statusLabel: STATUS_LABELS[next] });
      }

      if (action === "switch_view") {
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
        return jsonResponse({ ok: true, action, viewMode: nextView });
      }

      if (action === "poke") {
        const { data: memberships } = await supabase
          .from("room_members")
          .select("room_id, rooms(id, status)")
          .eq("user_id", me.id);
        const activeRoom = (memberships ?? [])
          .map((m) => m.rooms as unknown as { id: string; status: string } | null)
          .find((r) => r && r.status === "active");

        if (!activeRoom) {
          return errorResponse("尚未與夥伴連動", 400);
        }

        // Enforce turn-taking poke rule
        const { data: latestPoke } = await supabase
          .from("interactions")
          .select("sender_id")
          .eq("room_id", activeRoom.id)
          .eq("kind", "poke")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (latestPoke && latestPoke.sender_id === me.id) {
          return errorResponse("需要等對方回戳後才能繼續戳喔！", 409);
        }

        const { data: members } = await supabase
          .from("room_members")
          .select("user_id")
          .eq("room_id", activeRoom.id);
        const partner = members?.find((m) => m.user_id !== me.id);
        await supabase.from("interactions").insert({
          room_id: activeRoom.id,
          sender_id: me.id,
          receiver_id: partner?.user_id ?? null,
          entry_date: today.iso,
          kind: "poke",
        });
        return jsonResponse({ ok: true, action });
      }

      return errorResponse(`Unsupported action: ${action}`, 400);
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
    const today = todayInTimezone(tz);

    // Find active room (ignore archived/waiting rooms for partner display)
    const { data: memberships } = await supabase
      .from("room_members")
      .select("room_id, rooms(id, linked_since_date, anniversary_date, status)")
      .eq("user_id", me.id);

    const activeRoom = (memberships ?? [])
      .map(
        (m) =>
          m.rooms as unknown as {
            id: string;
            linked_since_date: string | null;
            anniversary_date: string | null;
            status: string;
          } | null,
      )
      .find((r) => r && r.status === "active") ?? null;

    type PartnerProfile = {
      id: string;
      display_name: string;
      birthday: string | null;
      current_status: string;
      status_label: string | null;
      status_expires_at: string | null;
      custom_bg_hex: string | null;
      character_sheet_url: string | null;
      raw_cutout_url: string | null;
      latest_quote_text: string | null;
    };

    let partner: PartnerProfile | null = null;
    if (activeRoom?.id) {
      const { data: members } = await supabase
        .from("room_members")
        .select(
          "user_id, profiles(id, display_name, birthday, current_status, status_label, status_expires_at, custom_bg_hex, character_sheet_url, raw_cutout_url, latest_quote_text)",
        )
        .eq("room_id", activeRoom.id);

      const other = members?.find((m) => m.user_id !== me.id);
      if (other?.profiles) {
        partner = other.profiles as unknown as PartnerProfile;
      }
    }

    // Fetch anniversaries (personal + room) for accurate holiday theme colors
    const [{ data: myAnnivs }, roomAnnivsRes] = await Promise.all([
      supabase
        .from("room_anniversaries")
        .select("anniversary_date")
        .eq("owner_id", me.id),
      activeRoom?.id
        ? supabase
            .from("room_anniversaries")
            .select("anniversary_date")
            .eq("room_id", activeRoom.id)
        : Promise.resolve({ data: [] as Array<{ anniversary_date: string }> }),
    ]);

    const sharedAnnivs = [
      ...(myAnnivs ?? []),
      ...(roomAnnivsRes.data ?? []),
      ...(activeRoom?.anniversary_date ? [{ anniversary_date: activeRoom.anniversary_date }] : []),
    ];

    // Fetch independent solo illustrations for today (me + partner)
    const ownerIds = partner ? [me.id, partner.id] : [me.id];
    const { data: illusRows } = await supabase
      .from("daily_illustrations")
      .select("owner_id, illustration_variant, processed_png_url, raw_image_url, quote_text_snapshot, holiday_tag")
      .eq("entry_date", today.iso)
      .eq("status", "approved")
      .in("owner_id", ownerIds);

    const rows = illusRows ?? [];
    const pickUserIllus = (uid: string) =>
      rows.find((r) => r.owner_id === uid && r.illustration_variant === "solo") ??
      rows.find((r) => r.owner_id === uid) ??
      null;

    const myIllus = pickUserIllus(me.id);
    const partnerIllus = partner ? pickUserIllus(partner.id) : null;

    const signStorage = async (bucket: string, path: string | null | undefined) => {
      if (!path) return null;
      const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 86_400);
      return data?.signedUrl ?? null;
    };

    const [myIllustrationUrl, partnerIllustrationUrl] = await Promise.all([
      myIllus?.processed_png_url || myIllus?.raw_image_url
        ? signStorage("illustrations", myIllus.processed_png_url ?? myIllus.raw_image_url)
        : signStorage("avatars", me.character_sheet_url ?? me.raw_cutout_url),
      partner
        ? partnerIllus?.processed_png_url || partnerIllus?.raw_image_url
          ? signStorage("illustrations", partnerIllus.processed_png_url ?? partnerIllus.raw_image_url)
          : signStorage("avatars", partner.character_sheet_url ?? partner.raw_cutout_url)
        : Promise.resolve(null),
    ]);

    const myHolidayTag =
      myIllus?.holiday_tag ??
      resolveHolidayTag({ dateIso: today.iso, anniversaries: sharedAnnivs, birthday: me.birthday });
    const partnerHolidayTag = partner
      ? (partnerIllus?.holiday_tag ??
        resolveHolidayTag({
          dateIso: today.iso,
          anniversaries: sharedAnnivs,
          birthday: partner.birthday,
        }))
      : null;

    const myColors = resolveCardColors(me.custom_bg_hex, myHolidayTag);
    const myStatusObj = resolveStatus(me);
    const myQuoteText =
      myIllus?.quote_text_snapshot ??
      me.latest_quote_text ??
      "慢慢來也沒關係，每一步都在算數。";

    const meCard = {
      name: me.display_name ?? "我",
      ...myStatusObj,
      quoteText: myQuoteText,
      illustrationUrl: myIllustrationUrl,
      ...myColors,
    };

    const partnerCard = partner
      ? {
          name: partner.display_name ?? "夥伴",
          ...resolveStatus(partner),
          quoteText:
            partnerIllus?.quote_text_snapshot ??
            partner.latest_quote_text ??
            "把心放輕一點，好運才擠得進來。",
          illustrationUrl: partnerIllustrationUrl,
          ...resolveCardColors(partner.custom_bg_hex, partnerHolidayTag),
        }
      : null;

    const effectiveViewMode = partner ? (me.widget_view_mode ?? "dual") : "me";
    const appTheme = resolveContrastColors(me.app_bg_hex, "#F6F3EC");
    const lunarText = formatLunarIsoTraditional(today.iso);

    const payload = {
      entryDate: today.iso,
      monthShort: today.monthShort,
      dayNumber: today.dayNumber,
      weekdayZh: today.weekdayZh,
      lunarText,
      showLunar: me.show_lunar ?? true,
      appUrl: DEFAULT_APP_URL,
      viewMode: effectiveViewMode,
      appBgHex: appTheme.bgHex,
      appInkHex: appTheme.inkHex,
      appMutedInkHex: appTheme.mutedInkHex,
      appAccentHex: appTheme.accentHex,
      appIsDark: appTheme.isDark,
      linkedDays: diffDaysInclusive(activeRoom?.linked_since_date ?? null, today.iso),
      me: meCard,
      partner: partnerCard,
      // Legacy compatibility fields
      quoteText: meCard.quoteText,
      illustrationUrl: meCard.illustrationUrl,
      myName: meCard.name,
      myStatus: meCard.status,
      myStatusLabel: meCard.statusLabel,
      partnerName: partnerCard?.name ?? null,
      partnerStatus: partnerCard?.status ?? null,
      partnerStatusLabel: partnerCard?.statusLabel ?? null,
    };

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (err) {
    return errorResponse(String(err), 500);
  }
});
