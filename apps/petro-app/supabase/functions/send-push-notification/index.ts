import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface PushPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  data?: Record<string, unknown>;
  targetShifts?: string[];
  fieldId?: string;
  testDeviceId?: string;
  deviceIds?: string[];
  urgent?: boolean;
}

type SubscriptionRow = {
  id: string;
  device_id: string;
  endpoint: string | null;
  p256dh: string | null;
  auth: string | null;
  shift_group: string | null;
  player_name: string | null;
};

// ===== Crypto Helpers =====

function base64UrlDecode(str: string): Uint8Array {
  const base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(base64 + padding);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concatUint8Arrays(...arrays: Uint8Array[]): Uint8Array {
  const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const arr of arrays) {
    result.set(arr, offset);
    offset += arr.length;
  }
  return result;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

async function hkdfExtract(salt: Uint8Array, ikm: Uint8Array): Promise<Uint8Array> {
  const saltBuffer = salt.length ? toArrayBuffer(salt) : new ArrayBuffer(32);
  const key = await crypto.subtle.importKey("raw", saltBuffer, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const result = await crypto.subtle.sign("HMAC", key, toArrayBuffer(ikm));
  return new Uint8Array(result);
}

async function hkdfExpand(prk: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", toArrayBuffer(prk), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const result = new Uint8Array(length);
  let prev = new Uint8Array(0);
  let offset = 0;
  let counter = 1;

  while (offset < length) {
    const input = concatUint8Arrays(prev, info, new Uint8Array([counter]));
    const output = new Uint8Array(await crypto.subtle.sign("HMAC", key, toArrayBuffer(input)));
    const toCopy = Math.min(output.length, length - offset);
    result.set(output.subarray(0, toCopy), offset);
    prev = output;
    offset += toCopy;
    counter++;
  }

  return result;
}

async function deriveKey(sharedSecret: Uint8Array, authSecret: Uint8Array, clientPublicKey: Uint8Array, serverPublicKey: Uint8Array): Promise<{ contentEncryptionKey: Uint8Array; nonce: Uint8Array }> {
  const authInfo = new TextEncoder().encode("Content-Encoding: auth\0");
  const prk = await hkdfExtract(authSecret, sharedSecret);
  const ikm = await hkdfExpand(prk, authInfo, 32);

  const keyInfo = concatUint8Arrays(
    new TextEncoder().encode("Content-Encoding: aes128gcm\0"),
    new Uint8Array([0, 65]),
    clientPublicKey,
    new Uint8Array([0, 65]),
    serverPublicKey
  );

  const prk2 = await hkdfExtract(new Uint8Array(0), ikm);
  const contentEncryptionKey = await hkdfExpand(prk2, concatUint8Arrays(new TextEncoder().encode("Content-Encoding: aes128gcm\0")), 16);
  const nonce = await hkdfExpand(prk2, concatUint8Arrays(new TextEncoder().encode("Content-Encoding: nonce\0")), 12);

  return { contentEncryptionKey, nonce };
}

async function encryptPayload(payload: string, p256dhKey: string, authKey: string): Promise<{ ciphertext: Uint8Array; salt: Uint8Array; serverPublicKey: Uint8Array }> {
  const clientPublicKey = base64UrlDecode(p256dhKey);
  const authSecret = base64UrlDecode(authKey);

  // Generate ephemeral key pair
  const serverKeyPair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);

  // Export server public key
  const serverPublicKeyRaw = await crypto.subtle.exportKey("raw", serverKeyPair.publicKey);
  const serverPublicKey = new Uint8Array(serverPublicKeyRaw);

  // Import client public key
  const clientKey = await crypto.subtle.importKey("raw", toArrayBuffer(clientPublicKey), { name: "ECDH", namedCurve: "P-256" }, false, []);

  // Derive shared secret
  const sharedSecretBuffer = await crypto.subtle.deriveBits({ name: "ECDH", public: clientKey }, serverKeyPair.privateKey, 256);
  const sharedSecret = new Uint8Array(sharedSecretBuffer);

  // Derive encryption keys
  const { contentEncryptionKey, nonce } = await deriveKey(sharedSecret, authSecret, clientPublicKey, serverPublicKey);

  // Generate random salt
  const salt = crypto.getRandomValues(new Uint8Array(16));

  // Prepare plaintext with padding
  const payloadBytes = new TextEncoder().encode(payload);
  const paddingLength = 0;
  const plaintext = new Uint8Array(2 + paddingLength + payloadBytes.length);
  plaintext[0] = (paddingLength >> 8) & 0xff;
  plaintext[1] = paddingLength & 0xff;
  plaintext.set(payloadBytes, 2 + paddingLength);

  // Encrypt
  const aesKey = await crypto.subtle.importKey("raw", toArrayBuffer(contentEncryptionKey), { name: "AES-GCM" }, false, ["encrypt"]);
  const ciphertextBuffer = await crypto.subtle.encrypt({ name: "AES-GCM", iv: toArrayBuffer(nonce) }, aesKey, toArrayBuffer(plaintext));
  const ciphertext = new Uint8Array(ciphertextBuffer);

  return { ciphertext, salt, serverPublicKey };
}

function buildAes128GcmPayload(salt: Uint8Array, serverPublicKey: Uint8Array, ciphertext: Uint8Array): Uint8Array {
  const recordSize = 4096;
  const header = new Uint8Array(16 + 4 + 1 + serverPublicKey.length);
  header.set(salt, 0);
  header[16] = (recordSize >> 24) & 0xff;
  header[17] = (recordSize >> 16) & 0xff;
  header[18] = (recordSize >> 8) & 0xff;
  header[19] = recordSize & 0xff;
  header[20] = serverPublicKey.length;
  header.set(serverPublicKey, 21);

  return concatUint8Arrays(header, ciphertext);
}

async function createVapidJwt(endpoint: string, vapidPublicKey: string, vapidPrivateKey: string): Promise<string> {
  const url = new URL(endpoint);
  const audience = `${url.protocol}//${url.host}`;

  const header = { typ: "JWT", alg: "ES256" };
  const payload = {
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: "mailto:admin@petroshift.app",
  };

  const headerB64 = base64UrlEncode(new TextEncoder().encode(JSON.stringify(header)));
  const payloadB64 = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const unsignedToken = `${headerB64}.${payloadB64}`;

  // Import VAPID private key
  const publicKeyBytes = base64UrlDecode(vapidPublicKey);
  const privateKeyBytes = base64UrlDecode(vapidPrivateKey);

  if (publicKeyBytes.length !== 65 || publicKeyBytes[0] !== 0x04) {
    throw new Error(`Invalid VAPID public key: expected 65 bytes, got ${publicKeyBytes.length}`);
  }
  if (privateKeyBytes.length !== 32) {
    throw new Error(`Invalid VAPID private key: expected 32 bytes, got ${privateKeyBytes.length}`);
  }

  const x = publicKeyBytes.slice(1, 33);
  const y = publicKeyBytes.slice(33, 65);

  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: base64UrlEncode(x),
    y: base64UrlEncode(y),
    d: base64UrlEncode(privateKeyBytes),
  };

  const privateKey = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);

  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, new TextEncoder().encode(unsignedToken));

  // Convert DER signature to raw format
  const sigBytes = new Uint8Array(signature);
  let r: Uint8Array, s: Uint8Array;

  if (sigBytes.length === 64) {
    r = sigBytes.slice(0, 32);
    s = sigBytes.slice(32, 64);
  } else {
    // DER format
    let offset = 2;
    const rLen = sigBytes[offset + 1];
    offset += 2;
    r = sigBytes.slice(offset, offset + rLen);
    offset += rLen;
    const sLen = sigBytes[offset + 1];
    offset += 2;
    s = sigBytes.slice(offset, offset + sLen);

    // Remove leading zeros and pad to 32 bytes
    while (r.length > 32 && r[0] === 0) r = r.slice(1);
    while (s.length > 32 && s[0] === 0) s = s.slice(1);
    if (r.length < 32) r = concatUint8Arrays(new Uint8Array(32 - r.length), r);
    if (s.length < 32) s = concatUint8Arrays(new Uint8Array(32 - s.length), s);
  }

  const rawSig = concatUint8Arrays(r, s);
  const signatureB64 = base64UrlEncode(rawSig);

  return `${unsignedToken}.${signatureB64}`;
}

// ===== Main Handler =====

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
    const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");

    if (!vapidPublicKey || !vapidPrivateKey) {
      console.error("VAPID keys not configured");
      return new Response(JSON.stringify({ error: "VAPID keys not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    const payload: PushPayload = await req.json();

    console.log("📬 Push request:", { title: payload.title, testDeviceId: payload.testDeviceId, targetShifts: payload.targetShifts });

    let query = supabase
      .from("push_subscriptions")
      .select("*")
      .eq("is_active", true)
      .eq("subscription_type", "web_push")
      .not("endpoint", "is", null)
      .not("p256dh", "is", null)
      .not("auth", "is", null);

    if (payload.testDeviceId) {
      console.log("🧪 Test mode: device", payload.testDeviceId);
      query = query.eq("device_id", payload.testDeviceId);
    } else if (payload.deviceIds && payload.deviceIds.length > 0) {
      query = query.in("device_id", payload.deviceIds);
    } else if (payload.targetShifts && payload.targetShifts.length > 0) {
      query = query.in("shift_group", payload.targetShifts);
    }

    const { data, error: fetchError } = await query;
    if (fetchError) {
      console.error("Error fetching subscriptions:", fetchError);
      return new Response(JSON.stringify({ error: "Failed to fetch subscriptions" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const subscriptions = (data || []) as SubscriptionRow[];
    console.log(`📊 Found ${subscriptions.length} subscriptions`);

    if (subscriptions.length === 0) {
      return new Response(
        JSON.stringify({ success: true, sent: 0, failed: 0, message: "No active subscriptions" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const notificationPayload = JSON.stringify({
      title: payload.title,
      body: payload.body,
      icon: payload.icon || "/icons/icon-192x192.png",
      badge: payload.badge || "/icons/icon-96x96.png",
      data: payload.data || {},
      urgent: payload.urgent === true,
    });

    let sent = 0;
    let failed = 0;
    const results: Array<{ device_id: string; status: string; code?: number; error?: string }> = [];

    for (const sub of subscriptions) {
      if (!sub.endpoint || !sub.p256dh || !sub.auth) {
        failed++;
        results.push({ device_id: sub.device_id, status: "failed", error: "missing keys" });
        continue;
      }

      try {
        console.log(`📤 Sending to ${sub.device_id}...`);

        // Encrypt the payload
        const { ciphertext, salt, serverPublicKey } = await encryptPayload(notificationPayload, sub.p256dh, sub.auth);
        const body = buildAes128GcmPayload(salt, serverPublicKey, ciphertext);

        // Create VAPID JWT
        const jwt = await createVapidJwt(sub.endpoint, vapidPublicKey, vapidPrivateKey);

        const response = await fetch(sub.endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "Content-Encoding": "aes128gcm",
            "TTL": "86400",
            "Urgency": "high",
            "Authorization": `vapid t=${jwt}, k=${vapidPublicKey}`,
          },
          body: toArrayBuffer(body),
        });

        if (response.ok || response.status === 201) {
          sent++;
          results.push({ device_id: sub.device_id, status: "sent", code: response.status });
          console.log(`✅ Sent to ${sub.device_id}`);
        } else {
          failed++;
          const errorText = await response.text();
          results.push({ device_id: sub.device_id, status: "failed", code: response.status, error: errorText });
          console.log(`❌ Failed ${sub.device_id}: ${response.status} - ${errorText}`);

          if (response.status === 404 || response.status === 410) {
            console.log(`🗑️ Deactivating ${sub.device_id}`);
            await supabase.from("push_subscriptions").update({ is_active: false } as never).eq("id", sub.id);
          }
        }
      } catch (err) {
        failed++;
        const errorMsg = err instanceof Error ? err.message : "Unknown error";
        results.push({ device_id: sub.device_id, status: "failed", error: errorMsg });
        console.log(`❌ Exception for ${sub.device_id}: ${errorMsg}`);
      }
    }

    // Store latest notification
    await supabase.from("app_settings").upsert(
      {
        setting_key: "latest_push_notification",
        setting_value: {
          title: payload.title,
          body: payload.body,
          timestamp: new Date().toISOString(),
          stats: { sent, failed },
        },
        updated_at: new Date().toISOString(),
      } as never,
      { onConflict: "setting_key" }
    );

    console.log(`📊 Final: ${sent} sent, ${failed} failed`);

    return new Response(
      JSON.stringify({ success: sent > 0, sent, failed, results, message: `${sent} sent, ${failed} failed` }),
      { status: sent > 0 ? 200 : 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    console.error("❌ Error:", errorMessage);
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
