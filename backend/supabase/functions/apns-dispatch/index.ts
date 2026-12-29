import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getServiceClient } from "../_shared/supabase.ts";

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes =
    typeof input === "string" ? new TextEncoder().encode(input) : input;
  let str = "";
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToDer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function createApnsJwt(): Promise<string> {
  const keyId = Deno.env.get("APNS_KEY_ID")!;
  const teamId = Deno.env.get("APNS_TEAM_ID")!;
  const p8Pem = Deno.env.get("APNS_PRIVATE_KEY_P8")!.replace(/\\n/g, "\n");

  const header = base64UrlEncode(JSON.stringify({ alg: "ES256", kid: keyId }));
  const payload = base64UrlEncode(
    JSON.stringify({ iss: teamId, iat: Math.floor(Date.now() / 1000) }),
  );
  const signingInput = `${header}.${payload}`;

  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToDer(p8Pem),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );

  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    cryptoKey,
    new TextEncoder().encode(signingInput),
  );

  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { target_user_ids, title, body, event_kind, room_id, entry_date } =
      await req.json();

    if (!Array.isArray(target_user_ids) || target_user_ids.length === 0) {
      return jsonResponse({ dispatched: 0 });
    }

    const bundleId = Deno.env.get("IOS_BUNDLE_ID") ?? "com.duocalendar.app";
    const isSandbox = Deno.env.get("APNS_USE_SANDBOX") === "true";
    const apnsHost = isSandbox
      ? "https://api.sandbox.push.apple.com"
      : "https://api.push.apple.com";

    if (!Deno.env.get("APNS_PRIVATE_KEY_P8")) {
      return jsonResponse({
        dispatched: 0,
        skipped: "APNS_PRIVATE_KEY_P8 not configured",
      });
    }

    const jwt = await createApnsJwt();
    const supabase = getServiceClient();

    const { data: tokens } = await supabase
      .from("device_tokens")
      .select("*")
      .in("user_id", target_user_ids)
      .eq("platform", "ios");

    const results: Array<{ token_kind: string; status: number }> = [];

    for (const row of tokens ?? []) {
      const isWidgetPush = row.token_kind === "widget" && row.os_major_version >= 26;
      const apnsTopic = isWidgetPush
        ? `${bundleId}.push-type.widgets`
        : bundleId;
      const pushType = isWidgetPush ? "widgets" : "alert";

      const apnsPayload = isWidgetPush
        ? {
            aps: {
              "content-changed": true,
            },
          }
        : {
            aps: {
              alert: { title, body },
              "mutable-content": 1,
              sound: "default",
            },
            duo_event: { event_kind, room_id, entry_date },
          };

      const resp = await fetch(`${apnsHost}/3/device/${row.token}`, {
        method: "POST",
        headers: {
          authorization: `bearer ${jwt}`,
          "apns-topic": apnsTopic,
          "apns-push-type": pushType,
          "apns-priority": isWidgetPush ? "5" : "10",
        },
        body: JSON.stringify(apnsPayload),
      });

      results.push({ token_kind: row.token_kind, status: resp.status });
    }

    return jsonResponse({ dispatched: results.length, results });
  } catch (err) {
    return errorResponse(String(err), 500);
  }
});
