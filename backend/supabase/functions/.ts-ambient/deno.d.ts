// Ambient type shims for standard TypeScript Language Server (tsserver) when editing
// Supabase Edge Functions without the Deno VS Code extension enabled.
// Excluded from Deno via backend/supabase/functions/deno.json.

declare namespace Deno {
  namespace env {
    function get(key: string): string | undefined;
    function set(key: string, value: string): void;
    function toObject(): Record<string, string>;
  }

  function serve(
    handler: (req: Request) => Response | Promise<Response>,
  ): { finished: Promise<void>; shutdown(): Promise<void> };
  function serve(
    options: { port?: number; hostname?: string; signal?: AbortSignal },
    handler: (req: Request) => Response | Promise<Response>,
  ): { finished: Promise<void>; shutdown(): Promise<void> };
}

declare module "https://esm.sh/@supabase/supabase-js@2.49.1" {
  export { createClient, type SupabaseClient } from "@supabase/supabase-js";
}

declare module "npm:fast-png@6.2.0" {
  export interface DecodedPng {
    width: number;
    height: number;
    data: Uint8Array | Uint16Array;
    depth: 1 | 2 | 4 | 8 | 16;
    channels: 1 | 2 | 3 | 4;
  }

  export interface EncodePngInput {
    width: number;
    height: number;
    data: Uint8Array | Uint16Array;
    depth?: 8 | 16;
    channels?: 1 | 2 | 3 | 4;
  }

  export function decode(data: Uint8Array): DecodedPng;
  export function encode(png: EncodePngInput): Uint8Array;
}

declare module "npm:jpeg-js@0.4.4" {
  interface DecodedJpeg {
    width: number;
    height: number;
    data: Uint8Array;
  }
  const jpeg: {
    decode(
      data: Uint8Array,
      opts?: { useTArray?: boolean; formatAsRGBA?: boolean },
    ): DecodedJpeg;
  };
  export default jpeg;
}

declare module "npm:web-push@3.6.7" {
  interface PushSubscriptionKeys {
    p256dh: string;
    auth: string;
  }
  interface PushSubscription {
    endpoint: string;
    keys: PushSubscriptionKeys;
  }
  interface SendOptions {
    TTL?: number;
    urgency?: "very-low" | "low" | "normal" | "high";
  }
  const webpush: {
    setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
    sendNotification(
      subscription: PushSubscription,
      payload?: string | Uint8Array | null,
      options?: SendOptions,
    ): Promise<{ statusCode: number; body: string }>;
  };
  export default webpush;
}
