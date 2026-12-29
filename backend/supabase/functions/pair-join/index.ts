import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getServiceClient, requireAuthUser } from "../_shared/supabase.ts";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    if (!user) return errorResponse("Unauthorized", 401);

    const { action, invite_code, timezone } = await req.json();
    const supabase = getServiceClient();

    if (action === "create") {
      const tz = timezone ?? "Asia/Taipei";
      let inviteCode = generateInviteCode();

      const { data: room, error: roomErr } = await supabase
        .from("rooms")
        .insert({
          invite_code: inviteCode,
          anchor_timezone: tz,
          status: "waiting",
        })
        .select("*")
        .single();

      if (roomErr || !room) {
        return errorResponse(`Create room failed: ${roomErr?.message}`, 500);
      }

      await supabase.from("room_members").insert({
        room_id: room.id,
        user_id: user.id,
        role: "owner",
      });

      return jsonResponse({ room });
    }

    if (action === "join") {
      const normalized = String(invite_code ?? "").trim().toUpperCase();
      if (normalized.length !== 6) {
        return errorResponse("Invalid 6-character invite code", 400);
      }

      const { data: room, error: findErr } = await supabase
        .from("rooms")
        .select("*, room_members(user_id)")
        .eq("invite_code", normalized)
        .neq("status", "archived")
        .maybeSingle();

      if (findErr || !room) return errorResponse("Invite code not found", 404);

      const members = (room.room_members as Array<{ user_id: string }>) ?? [];
      if (members.some((m) => m.user_id === user.id)) {
        return jsonResponse({ room, already_member: true });
      }

      if (members.length >= room.max_members) {
        return errorResponse("Room is full", 409);
      }

      await supabase.from("room_members").insert({
        room_id: room.id,
        user_id: user.id,
        role: "member",
      });

      // Lock linked_since_date when room becomes active (2nd member joins)
      const linkedDate =
        room.linked_since_date ?? todayInTimezone(room.anchor_timezone);

      const { data: updatedRoom } = await supabase
        .from("rooms")
        .update({
          status: "active",
          linked_since_date: linkedDate,
        })
        .eq("id", room.id)
        .select("*")
        .single();

      return jsonResponse({ room: updatedRoom });
    }

    return errorResponse("Unsupported action (use 'create' or 'join')", 400);
  } catch (err) {
    return errorResponse(String(err), 500);
  }
});
