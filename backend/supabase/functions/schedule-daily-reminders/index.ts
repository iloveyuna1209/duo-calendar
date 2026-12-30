import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getServiceClient } from "../_shared/supabase.ts";

/**
 * Scheduled Daily Reminders Dispatcher (runs every 5 minutes via pg_cron + Vault).
 *
 * For each user with active Web Push subscription(s) and `daily_reminder_enabled = true`,
 * evaluates their own `timezone` and custom `daily_reminder_time` (HH:MM).
 * When the local clock enters [targetTime, targetTime + 30min), dispatches once per day:
 *   1. `daily_morning`: Daily illustration & quote ready reminder
 *   2. `special_day`:   Custom anniversary / partner birthday / own birthday reminder
 *   3. `milestone`:     Linked days milestone unlock (7 / 30 / 100 / 365n days)
 */

interface LocalClock {
  dateIso: string; // YYYY-MM-DD
  year: number;
  month: number;
  day: number;
  minutesSinceMidnight: number;
}

function getLocalClock(timezone: string, now: Date = new Date()): LocalClock {
  let safeTz = timezone || "Asia/Taipei";
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
  } catch {
    safeTz = "Asia/Taipei";
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
  }

  const y = Number(parts.find((p) => p.type === "year")?.value ?? "2026");
  const m = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const d = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  const hh = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const mm = Number(parts.find((p) => p.type === "minute")?.value ?? "0");

  return {
    dateIso: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    year: y,
    month: m,
    day: d,
    minutesSinceMidnight: hh * 60 + mm,
  };
}

function parseReminderMinutes(hhmm?: string | null): number {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return 8 * 60 + 30;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function sameMonthDayIso(dateIso: string, targetIso?: string | null): boolean {
  if (!targetIso || targetIso.length < 10) return false;
  return dateIso.slice(5, 10) === targetIso.slice(5, 10);
}

function diffDaysInclusive(startIso?: string | null, todayIso?: string): number {
  if (!startIso || !todayIso) return 0;
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ty, tm, td] = todayIso.split("-").map(Number);
  if (!sy || !ty) return 0;
  const sMs = Date.UTC(sy, sm - 1, sd);
  const tMs = Date.UTC(ty, tm - 1, td);
  const days = Math.floor((tMs - sMs) / 86_400_000) + 1;
  return days > 0 ? days : 0;
}

function resolveMilestoneLabel(linkedDays: number): string | null {
  if (linkedDays === 7) return "連動 7 天小紙花";
  if (linkedDays === 30) return "連動 30 天紙膠帶";
  if (linkedDays === 100) return "連動 100 天金箔手繪";
  if (linkedDays >= 365 && linkedDays % 365 === 0) {
    return `連動 ${linkedDays} 天週年紀念`;
  }
  return null;
}

async function sendWebPush(params: {
  userId: string;
  title: string;
  body: string;
  eventKind: string;
  tag: string;
}): Promise<boolean> {
  const fnUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/web-push-dispatch`;
  try {
    const resp = await fetch(fnUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
      },
      body: JSON.stringify({
        target_user_ids: [params.userId],
        title: params.title,
        body: params.body,
        event_kind: params.eventKind,
        tag: params.tag,
        url: "/",
      }),
    });
    if (!resp.ok) return false;
    const data = await resp.json();
    return Number(data?.dispatched ?? 0) > 0;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const cronSecret = Deno.env.get("CRON_SECRET");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const reqCronHeader = req.headers.get("x-cron-secret");
  const reqAuth = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");

  const isAuthorized =
    (cronSecret && reqCronHeader === cronSecret) ||
    (serviceKey && reqAuth === serviceKey);
  if (!isAuthorized) {
    return errorResponse("Unauthorized scheduler request", 401);
  }

  let forceUserId: string | null = null;
  try {
    const body = await req.json();
    if (typeof body?.force_user_id === "string" && body.force_user_id.trim()) {
      forceUserId = body.force_user_id.trim();
    }
  } catch {
    // empty body ok
  }

  const supabase = getServiceClient();

  // Only inspect users who actually have at least one active Web Push subscription
  let subQuery = supabase.from("push_subscriptions").select("user_id");
  if (forceUserId) subQuery = subQuery.eq("user_id", forceUserId);
  const { data: subRows } = await subQuery;

  const userIds = Array.from(new Set((subRows ?? []).map((r) => r.user_id)));
  if (userIds.length === 0) {
    return jsonResponse({ checked_users: 0, sent: 0 });
  }

  const { data: profiles } = await supabase
    .from("profiles")
    .select(
      "id, display_name, timezone, birthday, daily_reminder_enabled, daily_reminder_time",
    )
    .in("id", userIds);

  const summary = {
    checked_users: profiles?.length ?? 0,
    daily_morning_sent: 0,
    special_day_sent: 0,
    milestone_sent: 0,
    skipped_window: 0,
    skipped_already_sent: 0,
  };

  for (const profile of profiles ?? []) {
    if (!forceUserId && profile.daily_reminder_enabled === false) {
      summary.skipped_window += 1;
      continue;
    }

    const clock = getLocalClock(profile.timezone || "Asia/Taipei");
    const targetMin = parseReminderMinutes(profile.daily_reminder_time);
    const inWindow =
      clock.minutesSinceMidnight >= targetMin &&
      clock.minutesSinceMidnight < targetMin + 30;

    if (!forceUserId && !inWindow) {
      summary.skipped_window += 1;
      continue;
    }

    // Check which reminders were already sent today for this user
    const { data: sentLogs } = await supabase
      .from("scheduled_notification_logs")
      .select("kind")
      .eq("user_id", profile.id)
      .eq("notify_date", clock.dateIso);

    const alreadySent = new Set((sentLogs ?? []).map((l) => l.kind));

    // Fetch active room, partner, anniversaries, and today's quote
    const { data: memberships } = await supabase
      .from("room_members")
      .select("room_id, rooms(id, status, linked_since_date, anniversary_date)")
      .eq("user_id", profile.id);

    const activeRoom = (memberships ?? [])
      .map(
        (m) =>
          m.rooms as unknown as {
            id: string;
            status: string;
            linked_since_date: string | null;
            anniversary_date: string | null;
          } | null,
      )
      .find((r) => r && r.status === "active");

    let partner: { id: string; display_name: string; birthday: string | null } | null = null;
    if (activeRoom) {
      const { data: roomMembers } = await supabase
        .from("room_members")
        .select("user_id, profiles(id, display_name, birthday)")
        .eq("room_id", activeRoom.id);
      const other = (roomMembers ?? []).find((m) => m.user_id !== profile.id);
      if (other?.profiles) {
        partner = other.profiles as unknown as {
          id: string;
          display_name: string;
          birthday: string | null;
        };
      }
    }

    // 1. Daily Morning Reminder
    if (!alreadySent.has("daily_morning")) {
      const { data: todayIllus } = await supabase
        .from("daily_illustrations")
        .select("quote_text_snapshot")
        .eq("owner_id", profile.id)
        .eq("entry_date", clock.dateIso)
        .maybeSingle();

      const greeting =
        clock.minutesSinceMidnight < 12 * 60
          ? "早安！今日專屬手繪年曆已送達"
          : clock.minutesSinceMidnight < 18 * 60
            ? "午安！來看看今天的專屬手繪年曆"
            : "晚安！別忘了翻開今天的專屬手繪年曆";
      const bodyText = todayIllus?.quote_text_snapshot
        ? `今日語錄：「${todayIllus.quote_text_snapshot}」`
        : "點開看看今天的專屬角色插畫與每日語錄吧！";

      const ok = await sendWebPush({
        userId: profile.id,
        title: greeting,
        body: bodyText,
        eventKind: "daily_morning",
        tag: `duo-morning-${clock.dateIso}`,
      });
      if (ok) {
        await supabase.from("scheduled_notification_logs").insert({
          user_id: profile.id,
          notify_date: clock.dateIso,
          kind: "daily_morning",
        });
        summary.daily_morning_sent += 1;
      }
    } else {
      summary.skipped_already_sent += 1;
    }

    // 2. Custom Anniversaries & Partner/Own Birthday Reminder
    if (!alreadySent.has("special_day")) {
      const [{ data: myAnnivs }, roomAnnivRes] = await Promise.all([
        supabase
          .from("room_anniversaries")
          .select("title, anniversary_date")
          .eq("owner_id", profile.id),
        activeRoom
          ? supabase
              .from("room_anniversaries")
              .select("title, anniversary_date")
              .eq("room_id", activeRoom.id)
          : Promise.resolve({ data: [] as Array<{ title: string; anniversary_date: string }> }),
      ]);

      const combinedAnnivs: Array<{ title: string; anniversary_date: string }> = [
        ...(myAnnivs ?? []),
        ...(roomAnnivRes.data ?? []),
      ];
      if (
        activeRoom?.anniversary_date &&
        !combinedAnnivs.some((a) => a.anniversary_date === activeRoom.anniversary_date)
      ) {
        combinedAnnivs.push({
          title: "專屬紀念日",
          anniversary_date: activeRoom.anniversary_date,
        });
      }

      const matchedAnnivs = combinedAnnivs.filter((a) =>
        sameMonthDayIso(clock.dateIso, a.anniversary_date),
      );
      const isPartnerBday = Boolean(partner && sameMonthDayIso(clock.dateIso, partner.birthday));
      const isMyBday = sameMonthDayIso(clock.dateIso, profile.birthday);

      const specialLines: string[] = [];
      if (matchedAnnivs.length > 0) {
        const first = matchedAnnivs[0];
        const origYear = Number(first.anniversary_date.slice(0, 4));
        const years = origYear > 0 ? clock.year - origYear : 0;
        const yearNote = years > 0 ? `第 ${years} 週年` : "";
        specialLines.push(
          `今天是「${first.title}」${yearNote}，年曆已換上專屬紀念主題！`,
        );
      }
      if (isPartnerBday && partner) {
        specialLines.push(
          `今天是 ${partner.display_name} 的生日！快點開年曆畫張便利貼送上祝福`,
        );
      }
      if (isMyBday) {
        specialLines.push(`生日快樂，${profile.display_name}！今天的年曆為你換上生日主題`);
      }

      if (specialLines.length > 0) {
        const ok = await sendWebPush({
          userId: profile.id,
          title: isPartnerBday && partner
            ? `今天是 ${partner.display_name} 的生日！`
            : matchedAnnivs.length > 0
              ? `紀念日提醒：${matchedAnnivs[0].title}`
              : `生日快樂，${profile.display_name}！`,
          body: specialLines.join(" "),
          eventKind: "special_day",
          tag: `duo-special-${clock.dateIso}`,
        });
        if (ok) {
          await supabase.from("scheduled_notification_logs").insert({
            user_id: profile.id,
            notify_date: clock.dateIso,
            kind: "special_day",
          });
          summary.special_day_sent += 1;
        }
      }
    }

    // 3. Linked Days Milestone Unlock Notification (7 / 30 / 100 / 365n)
    if (!alreadySent.has("milestone") && activeRoom?.linked_since_date) {
      const linkedDays = diffDaysInclusive(activeRoom.linked_since_date, clock.dateIso);
      const milestoneThemeName = resolveMilestoneLabel(linkedDays);
      if (milestoneThemeName) {
        const partnerLabel = partner ? `與 ${partner.display_name} ` : "";
        const ok = await sendWebPush({
          userId: profile.id,
          title: `解鎖連動第 ${linkedDays} 天里程碑！`,
          body: `恭喜${partnerLabel}達成連動第 ${linkedDays} 天，今日年曆已自動換上限定「${milestoneThemeName}」主題！`,
          eventKind: "milestone",
          tag: `duo-milestone-${linkedDays}`,
        });
        if (ok) {
          await supabase.from("scheduled_notification_logs").insert({
            user_id: profile.id,
            notify_date: clock.dateIso,
            kind: "milestone",
          });
          summary.milestone_sent += 1;
        }
      }
    }
  }

  return jsonResponse(summary);
});
