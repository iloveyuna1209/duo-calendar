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

    const { action, invite_code, timezone, room_id } = await req.json();
    const supabase = getServiceClient();

    if (action === "create") {
      // Reuse existing non-archived room if user is already in one (prevents duplicate orphan rooms)
      const { data: existingMemberships } = await supabase
        .from("room_members")
        .select("room_id, rooms(*)")
        .eq("user_id", user.id);

      for (const m of existingMemberships ?? []) {
        const existingRoom = m.rooms as unknown as { id: string; status: string } | null;
        if (existingRoom && existingRoom.status !== "archived") {
          return jsonResponse({ room: existingRoom, reused: true });
        }
      }

      const tz = timezone ?? "Asia/Taipei";
      const inviteCode = generateInviteCode();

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

      // Check if joining user is already in another non-archived room
      const { data: myMemberships } = await supabase
        .from("room_members")
        .select("room_id, rooms(id, status)")
        .eq("user_id", user.id);

      for (const m of myMemberships ?? []) {
        const otherRoom = m.rooms as unknown as { id: string; status: string } | null;
        if (!otherRoom || otherRoom.status === "archived" || otherRoom.id === room.id) continue;
        if (otherRoom.status === "active") {
          return errorResponse("請先解除目前的雙人連動，再加入其他房間", 409);
        }
        // Clean up own unused waiting room before joining partner's room
        await supabase.from("rooms").update({ status: "archived" }).eq("id", otherRoom.id);
        await supabase.from("room_members").delete().eq("room_id", otherRoom.id);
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

      // Notify room owner via Web Push that their partner just linked!
      const ownerIds = members.map((m) => m.user_id).filter((id) => id !== user.id);
      if (ownerIds.length > 0) {
        const { data: joiner } = await supabase
          .from("profiles")
          .select("display_name")
          .eq("id", user.id)
          .maybeSingle();
        const joinerName = joiner?.display_name || "你的夥伴";
        const fnUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/web-push-dispatch`;
        await fetch(fnUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({
            target_user_ids: ownerIds,
            title: "雙人年曆連動成功！",
            body: `${joinerName} 已加入你的房間，現在可以一起看雙人年曆囉`,
            event_kind: "pair_joined",
            tag: "duo-pair-joined",
            url: "/",
          }),
        }).catch(() => {});
      }

      return jsonResponse({ room: updatedRoom });
    }

    if (action === "leave") {
      let targetRoomId: string | null = room_id ?? null;

      if (!targetRoomId) {
        const { data: memberships } = await supabase
          .from("room_members")
          .select("room_id, rooms(id, status)")
          .eq("user_id", user.id);

        for (const m of memberships ?? []) {
          const r = m.rooms as unknown as { id: string; status: string } | null;
          if (r && r.status !== "archived") {
            targetRoomId = r.id;
            break;
          }
        }
      }

      if (!targetRoomId) {
        return jsonResponse({ ok: true, already_unlinked: true });
      }

      // Verify membership
      const { data: members } = await supabase
        .from("room_members")
        .select("user_id")
        .eq("room_id", targetRoomId);

      const isMember = members?.some((m) => m.user_id === user.id);
      if (!isMember) {
        return errorResponse("Forbidden room access", 403);
      }

      // Archive room and remove memberships so both users cleanly revert to solo mode
      // while preserving all personal daily illustrations, wins, and mood entries.
      await supabase
        .from("rooms")
        .update({ status: "archived" })
        .eq("id", targetRoomId);

      await supabase
        .from("room_members")
        .delete()
        .eq("room_id", targetRoomId);

      // Reset view mode back to 'me' for affected users
      const memberIds = (members ?? []).map((m) => m.user_id);
      if (memberIds.length > 0) {
        await supabase
          .from("profiles")
          .update({ widget_view_mode: "me" })
          .in("id", memberIds);
      }

      return jsonResponse({ ok: true, unlinked_room_id: targetRoomId });
    }

    return errorResponse("Unsupported action (use 'create', 'join', or 'leave')", 400);
  } catch (err) {
    return errorResponse(String(err), 500);
  }
});
