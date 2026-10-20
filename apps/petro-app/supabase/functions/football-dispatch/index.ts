import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

// ───── FCM HTTP v1 (حساب خدمة مشروع petro-736ce في سر FCM_SERVICE_ACCOUNT) ─────
const b64u = (buf: ArrayBuffer | string) => {
  const bytes = typeof buf === "string" ? new TextEncoder().encode(buf) : new Uint8Array(buf);
  let s = ""; bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
async function fcmAccessToken(sa: { client_email: string; private_key: string; token_uri?: string }) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64u(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: sa.token_uri ?? "https://oauth2.googleapis.com/token", iat: now, exp: now + 3300,
  }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claim}`));
  const r = await fetch(sa.token_uri ?? "https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${b64u(sig)}` }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error("fcm auth failed");
  return j.access_token as string;
}

// ───── APNs مباشرة (مفتاح .p8 في أسرار APNS_*): لأجهزة iOS ─────
let apnsJwt: { t: string; at: number } | null = null;
async function apnsToken() {
  if (apnsJwt && Date.now() - apnsJwt.at < 40 * 60 * 1000) return apnsJwt.t;
  const pem = (Deno.env.get("APNS_KEY_P8") ?? "").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(JSON.stringify({ alg: "ES256", kid: Deno.env.get("APNS_KEY_ID") }));
  const claim = b64u(JSON.stringify({ iss: Deno.env.get("APNS_TEAM_ID"), iat: Math.floor(Date.now() / 1000) }));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`${head}.${claim}`));
  apnsJwt = { t: `${head}.${claim}.${b64u(sig)}`, at: Date.now() };
  return apnsJwt.t;
}
async function sendApns(tokens: string[], title: string, body: string, data: Record<string, string>, plain = false) {
  if (!Deno.env.get("APNS_KEY_P8")) return { sent: 0, failed: tokens.length, dead: [] as string[] };
  const jwt = await apnsToken();
  let sent = 0, failed = 0; const dead: string[] = [];
  await Promise.all(tokens.map(async (token) => {
    const r = await fetch(`https://api.push.apple.com/3/device/${token}`, {
      method: "POST",
      headers: { authorization: `bearer ${jwt}`, "apns-topic": "net.wardyat.petro", "apns-push-type": "alert", "apns-priority": "10", "content-type": "application/json" },
      body: JSON.stringify({ aps: plain ? { alert: { title, body }, sound: "default", "thread-id": "captain" } : { alert: { title, body }, sound: "default", "interruption-level": "time-sensitive", "relevance-score": 1, category: "FOOTBALL_CALL", "thread-id": "football" }, ...data }),
    });
    if (r.ok) sent++;
    else { failed++; const t = await r.text(); if (r.status === 410 || /BadDeviceToken|Unregistered|DeviceTokenNotForTopic/.test(t)) dead.push(token); }
  }));
  return { sent, failed, dead };
}

// client_cap: 2 = نسخة التطبيق التي تفهم رسائل البيانات (شاشة النداء الكاملة)؛ الأقدم تستلم إشعاراً عادياً
type Tok = { token: string; platform: string; client_cap?: number };
async function sendAll(toks: Tok[], title: string, body: string, data: Record<string, string>, plain = false) {
  const android = toks.filter((t) => t.platform !== "ios");
  // plain = تنبيه عادي (للكابتن): إشعار نظام لكل الإصدارات بلا شاشة نداء ولا أزرار جاي/مشغول
  const a2 = await sendFcm(android.filter((t) => !plain && (t.client_cap ?? 0) >= 2).map((t) => t.token), title, body, data, true);
  const a1 = await sendFcm(android.filter((t) => plain || (t.client_cap ?? 0) < 2).map((t) => t.token), title, body, data, false);
  const i = await sendApns(toks.filter((t) => t.platform === "ios").map((t) => t.token), title, body, data, plain);
  return { sent: a1.sent + a2.sent + i.sent, failed: a1.failed + a2.failed + i.failed, dead: [...a1.dead, ...a2.dead, ...i.dead] };
}

async function sendFcm(tokens: string[], title: string, body: string, data: Record<string, string>, dataOnly: boolean) {
  if (!tokens.length) return { sent: 0, failed: 0, dead: [] as string[] };
  const saRaw = Deno.env.get("FCM_SERVICE_ACCOUNT");
  if (!saRaw) return { sent: 0, failed: tokens.length, dead: [] as string[], error: "FCM not configured" };
  const sa = JSON.parse(saRaw);
  const at = await fcmAccessToken(sa);
  let sent = 0, failed = 0; const dead: string[] = [];
  await Promise.all(tokens.map(async (token) => {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: "POST", headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json" },
      // نسخة جديدة (cap>=2): بيانات فقط بأولوية عالية → PetroMessagingService يبني الإشعار بنفسه
      // (شاشة نداء كاملة فوق القفل، أزرار «جاي/مشغول»، قناة عالية الأهمية).
      // نسخة قديمة: إشعار جاهز يعرضه النظام كما كان.
      body: JSON.stringify({ message: dataOnly
        ? { token, data: { ...data, title, body }, android: { priority: "HIGH", ttl: "1800s" } }
        : { token, notification: { title, body }, data,
            android: { priority: "HIGH", notification: { channel_id: "football", sound: "default" } },
            apns: { headers: { "apns-priority": "10" }, payload: { aps: { sound: "default", "interruption-level": "time-sensitive" } } } },
      }),
    });
    if (r.ok) sent++;
    else { failed++; const t = await r.text(); if (/UNREGISTERED|INVALID_ARGUMENT/.test(t)) dead.push(token); }
  }));
  return { sent, failed, dead };
}

// ───── تنبيهات الكابتن (المرحلة 3): فرصة تجمّع، اكتمال العدد، قلّة المنضمّين ─────
// deno-lint-ignore no-explicit-any
async function captainAlerts(admin: any, out: string[]) {
  const nowSa = new Date(Date.now() + 3 * 3600 * 1000);
  const hr = nowSa.getUTCHours();
  const today = nowSa.toISOString().slice(0, 10);
  const { data: rr } = await admin.from("football_rules").select("rules").eq("id", "default").maybeSingle();
  const rules = (rr?.rules ?? {}) as Record<string, unknown>;
  const threshold = Number(rules.captain_alert_threshold ?? 10);
  const fromH = Number(rules.captain_alert_from ?? 8), toH = Number(rules.captain_alert_to ?? 22);
  const { data: targets } = await admin.rpc("captain_alert_targets");
  type T = { user_id: string; field_id: string; field_name: string; shift_group: string };
  const all = (targets ?? []) as T[];
  if (!all.length) return;
  const { data: tk } = await admin.from("push_tokens").select("token, platform, client_cap, user_id").in("user_id", [...new Set(all.map((t) => t.user_id))]);
  const tokensOf = (uid: string) => ((tk ?? []) as (Tok & { user_id: string })[]).filter((t) => t.user_id === uid);
  const withPush = all.filter((t) => tokensOf(t.user_id).length);
  if (!withPush.length) return;

  async function notify(list: T[], kind: "suggest" | "full" | "low", gatheringId: string, day: string, title: string, text: string, data: Record<string, string>) {
    let sent = 0;
    for (const t of list) {
      const { data: ins } = await admin.from("captain_alerts").upsert(
        { user_id: t.user_id, kind, field_id: t.field_id, shift_group: t.shift_group, gathering_id: gatheringId, day },
        { onConflict: "user_id,kind,field_id,shift_group,gathering_id,day", ignoreDuplicates: true }).select("id");
      if (!ins || !ins.length) continue; // أُرسل سابقاً
      const toks = tokensOf(t.user_id);
      const res = await sendAll(toks, title, text, data, true);
      if (res.dead.length) await admin.from("push_tokens").delete().in("token", res.dead);
      sent += res.sent;
    }
    return sent;
  }

  // 1) فرصة تجمّع: أفضل وقت قادم فيه ≥ العتبة متاحاً من نطاق الكابتن، ولا يوجد تجمّع قائم له
  if (hr >= fromH && hr < toH) {
    const keys = new Map<string, T[]>();
    for (const t of withPush) { const k = `${t.field_id}|${t.shift_group}`; keys.set(k, [...(keys.get(k) ?? []), t]); }
    for (const [k, list] of keys) {
      const [fieldId, group] = k.split("|");
      const { data: act } = await admin.from("football_gatherings").select("id, shift_group").eq("field_id", fieldId).eq("status", "active").gt("gathering_time", new Date().toISOString());
      if ((act ?? []).some((g: { shift_group: string | null }) => !group || g.shift_group === group || g.shift_group === null)) continue;
      const { data: best } = await admin.rpc("football_suggest_times", { p_field_id: fieldId, p_group: group || null, p_count: 1 });
      const b = (best ?? [])[0] as { slot_at: string; available_count: number; push_count: number } | undefined;
      if (!b || b.available_count < threshold) continue;
      const slotSa = new Date(new Date(b.slot_at).getTime() + 3 * 3600 * 1000);
      const dayLabel = slotSa.toISOString().slice(0, 10) === today ? "اليوم" : "غداً";
      const hhmm = new Date(b.slot_at).toLocaleTimeString("ar-SA", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" });
      const n = await notify(list, "suggest", "00000000-0000-0000-0000-000000000000", today,
        `⚽ ${list[0].field_name} — فرصة تجمّع`,
        `${dayLabel} الساعة ${hhmm} يتوفر ${b.available_count} لاعباً${group ? ` من مجموعة ${group}` : ""} (${b.push_count} سيصلهم التنبيه). افتح لوحتك وأنشئ التجمّع.`,
        { type: "football_captain", fieldId, group, slot: b.slot_at });
      if (n) out.push(`كابتن ${list[0].field_name}/${group || "الكل"}: فرصة ${b.available_count} — أُرسل ${n}`);
    }
  }

  // 2) ردود التجمّعات المُعلَنة: اكتمل العدد، أو قلّة المنضمّين قبل البدء بـ 45 دقيقة
  const { data: gs } = await admin.from("football_gatherings").select("id, field_id, shift_group, shift_type, gathering_time, max_players, created_at, announced_at")
    .eq("status", "active").not("announced_at", "is", null).gt("gathering_time", new Date().toISOString())
    .lt("gathering_time", new Date(Date.now() + 24 * 3600 * 1000).toISOString());
  for (const g of gs ?? []) {
    const { count } = await admin.from("football_registrations").select("id", { count: "exact", head: true })
      .eq("field_id", g.field_id).eq("shift_type", g.shift_type).gte("created_at", g.created_at);
    const joined = count ?? 0;
    const mins = (new Date(g.gathering_time).getTime() - Date.now()) / 60000;
    const rec = withPush.filter((t) => t.field_id === g.field_id && (t.shift_group === "" || t.shift_group === g.shift_group));
    if (!rec.length) continue;
    const day = new Date(new Date(g.gathering_time).getTime() + 3 * 3600 * 1000).toISOString().slice(0, 10);
    const hhmm = new Date(g.gathering_time).toLocaleTimeString("ar-SA", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" });
    if (g.max_players && joined >= g.max_players) {
      const n = await notify(rec, "full", g.id, day, `✅ اكتمل العدد — ${rec[0].field_name}`, `انضمّ ${joined} لاعباً لتجمّع الساعة ${hhmm}. العدد المطلوب مكتمل.`, { type: "football_captain", fieldId: g.field_id, group: g.shift_group ?? "" });
      if (n) out.push(`اكتمل ${g.id}`);
    } else if (mins <= 45 && joined < threshold) {
      const n = await notify(rec, "low", g.id, day, `⏳ ${rec[0].field_name} — الانضمام قليل`, `بقي أقل من 45 دقيقة على تجمّع الساعة ${hhmm} ولم ينضمّ سوى ${joined}. ذكّر من لم يردّ من لوحتك.`, { type: "football_captain", fieldId: g.field_id, group: g.shift_group ?? "" });
      if (n) out.push(`قلة ${g.id}`);
    }
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const cronOk = !!Deno.env.get("CRON_SECRET") && req.headers.get("x-cron-secret") === Deno.env.get("CRON_SECRET");
    const body = await req.json().catch(() => ({}));
    const mode = body.mode as "preview" | "call" | "announce" | "scheduled";

    // ───── الجدولة (من pg_cron): ينشئ تجمّع اليوم وينبّه المتاحين قبل وقت اللعب ─────
    if (mode === "scheduled") {
      if (!cronOk) return json({ error: "forbidden" }, 403);
      const nowSa = new Date(Date.now() + 3 * 3600 * 1000);
      const nowMin = nowSa.getUTCHours() * 60 + nowSa.getUTCMinutes();
      const { data: settings } = await admin.from("football_settings").select("*, football_fields(*)").eq("is_active", true);
      const out: string[] = [];
      for (const s of settings ?? []) {
        const dow = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][nowSa.getUTCDay()];
        if (Array.isArray(s.notification_days) && s.notification_days.length && !s.notification_days.includes(dow)) continue;
        const [ph, pm] = String(s.play_time).split(":").map(Number);
        const diff = nowMin - (ph * 60 + pm - s.reminder_minutes);
        if (diff < 0 || diff > 5) continue;
        const playAt = new Date(Date.UTC(nowSa.getUTCFullYear(), nowSa.getUTCMonth(), nowSa.getUTCDate(), ph - 3, pm));
        const dayStart = new Date(Date.UTC(nowSa.getUTCFullYear(), nowSa.getUTCMonth(), nowSa.getUTCDate(), -3, 0));
        const { data: ex } = await admin.from("football_gatherings").select("id").eq("field_id", s.field_id)
          .gte("gathering_time", dayStart.toISOString()).lt("gathering_time", new Date(dayStart.getTime() + 86400000).toISOString()).limit(1);
        if (ex && ex.length) continue;
        const { data: free } = await admin.rpc("football_free_players", { p_field_id: s.field_id, p_at: playAt.toISOString() });
        const ids = (free ?? []).map((p: { user_id: string }) => p.user_id);
        if (!ids.length) { out.push(`${s.football_fields?.name}: لا متاحين`); continue; }
        const { data: g } = await admin.from("football_gatherings").insert({
          field_id: s.field_id, gathering_time: playAt.toISOString(), shift_type: "auto",
          created_by: "النظام", expires_at: playAt.toISOString(), status: "active",
        }).select().single();
        const { data: toks } = await admin.from("push_tokens").select("token, platform, client_cap").in("user_id", ids);
        const res = await sendAll((toks ?? []) as Tok[],
          `⚽ كورة اليوم — ${s.football_fields?.name}`, `الساعة ${String(s.play_time).slice(0, 5)} — أنت متاح حسب جدولك`,
          { type: "football_gathering", gatheringId: g?.id ?? "", fieldId: s.field_id });
        if (res.dead.length) await admin.from("push_tokens").delete().in("token", res.dead);
        out.push(`${s.football_fields?.name}: متاحون ${ids.length}، أُرسل ${res.sent}`);
      }
      await captainAlerts(admin, out).catch((e) => out.push(`captainAlerts: ${e instanceof Error ? e.message : e}`));
      return json({ ok: true, out });
    }

    // ───── نداء/معاينة من الكابتن: الهوية من الـ JWT، والصلاحية داخل دالة القاعدة ─────
    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);
    const gid = body.gathering_id as string;
    const { data: g } = await admin.from("football_gatherings").select("id, field_id, gathering_time, shift_group, announced_at").eq("id", gid).single();
    if (!g) return json({ error: "not found" }, 404);
    // منع تكرار الإرسال: التجمّع المُعلَن لا يُعاد إعلانه إلا كتذكير لمن لم يردّ
    if (mode === "announce" && g.announced_at && !body.only_unresponded) return json({ error: "already_announced" }, 409);
    // announce/preview لوقت اللعب (at)، أما نداء «تعال الآن» فللمتاحين الآن
    const atRaw = mode === "call" ? undefined : (body.at ?? (mode === "announce" ? g.gathering_time : undefined));
    const atMs = atRaw ? new Date(String(atRaw)).getTime() : NaN;
    const when = new Date(Number.isFinite(atMs) ? atMs : Date.now()).toISOString();
    const { data: free, error } = await userClient.rpc("football_free_players", { p_field_id: g.field_id, p_at: when, p_group: g.shift_group ?? null });
    if (error) return json({ error: "not allowed" }, 403);
    let ids: string[] = (free ?? []).map((p: { user_id: string }) => p.user_id).filter((i: string) => i !== user.id);
    if (mode === "preview") return json({ available: ids.length, withPush: (free ?? []).filter((p: { has_push: boolean }) => p.has_push).length });
    if (body.only_unresponded) {
      const { data: ar } = await admin.from("football_arrivals").select("device_id").eq("gathering_id", gid);
      const done = new Set((ar ?? []).map((a: { device_id: string }) => a.device_id));
      ids = ids.filter((i) => !done.has(i));
    }
    const { data: toks } = await admin.from("push_tokens").select("token, platform, client_cap").in("user_id", ids);
    let title = String(body.title ?? "⚽ تجمّع الكورة"), text = String(body.body ?? "");
    if (mode === "announce") {
      const { data: f } = await admin.from("football_fields").select("name").eq("id", g.field_id).single();
      const hhmm = new Date(g.gathering_time).toLocaleTimeString("ar-SA", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" });
      title = `${body.only_unresponded ? "🔔 تذكير — " : ""}⚽ كورة اليوم — ${f?.name ?? "الملعب"}`; text = `الساعة ${hhmm} — وقتك فاضي حسب جدولك ولا يتعارض مع ورديتك. جاي معنا؟`;
    }
    const res = await sendAll((toks ?? []) as Tok[], title, text,
      { type: mode === "announce" ? "football_gathering" : "football_call", callId: String(body.call_id ?? ""), gatheringId: gid, fieldId: g.field_id });
    if (res.dead.length) await admin.from("push_tokens").delete().in("token", res.dead);
    if (mode === "announce" && res.sent > 0 && !g.announced_at) await admin.from("football_gatherings").update({ announced_at: new Date().toISOString() }).eq("id", gid);
    return json({ available: ids.length, sent: res.sent, failed: res.failed, total: ids.length, noPush: ids.length - (toks ?? []).length });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "unknown" }, 500);
  }
});
