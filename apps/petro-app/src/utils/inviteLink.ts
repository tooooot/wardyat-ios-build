/** دعوة مشرف: منتقي جهات الاتصال الأصلي + استقبال رابط الدعوة petro://invite/<token> + نص الرسالة. */
import { registerPlugin, Capacitor } from '@capacitor/core';

interface ContactPickPlugin {
  pick(): Promise<{ name?: string; phone?: string }>;
  takePendingInvite(): Promise<{ token?: string }>;
  addListener(ev: 'invite', cb: (d: { token: string }) => void): Promise<{ remove: () => Promise<void> }>;
}
const Native = registerPlugin<ContactPickPlugin>('ContactPick');
export const nativeContacts = () => Capacitor.isNativePlatform();

export const TOKEN_RE = /^[0-9a-f]{64}$/;
export const PENDING_KEY = 'petro_pending_invite';
export const inviteUrl = (token: string) => `https://apps.wardyat.net/petro/i/?t=${token}`;

/** جهة اتصال واحدة من منتقي النظام؛ null عند الإلغاء أو على الويب */
export async function pickContact(): Promise<{ name: string; phone: string } | null> {
  if (!nativeContacts()) return null;
  try {
    const r = await Native.pick();
    return r.phone ? { name: r.name ?? '', phone: r.phone } : null;
  } catch { return null; }
}

/** 05xxxxxxxx أو +966… أو 00966… ← 966xxxxxxxxx (أرقام فقط) لرابط واتساب */
export function waNumber(raw: string): string {
  let d = raw.replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, '');
  if (/^0\d{9}$/.test(d)) d = '966' + d.slice(1);
  else if (/^5\d{8}$/.test(d)) d = '966' + d;
  return d.replace(/\D/g, '');
}

/** الرسالة تصل لغيرك: عربية دائماً مهما كانت لغة المرسل */
const ROLE_AR: Record<string, string> = { admin: 'مدير', moderator: 'مُدخِل بيانات', captain: 'كابتن وردية', lead_captain: 'كابتن رئيسي', calendar_editor: 'محرر المواعيد', payroll_editor: 'محرر الرواتب' };
export function inviteMessage(role: string, token: string): string {
  return `دعوة لإدارة «ورديات بترو» بدور: ${ROLE_AR[role] ?? role}\n\nافتح الرابط، يحمّل لك التطبيق إن لم يكن عندك، ثم ادخل بـ Google أو Apple:\n${inviteUrl(token)}\n\nالرابط لك وحدك ويصلح ٣ أيام.`;
}

/** يستمع للرابط (تطبيق حيّ) ويأخذ ما حُفظ في البدء البارد؛ يحفظ الرمز ليُقبل بعد الدخول */
export function listenForInvites(onToken: (t: string) => void): () => void {
  if (!nativeContacts()) return () => {};
  let off: (() => Promise<void>) | undefined; let alive = true;
  const take = (t?: string) => { if (t && TOKEN_RE.test(t)) { try { localStorage.setItem(PENDING_KEY, t); } catch { /* */ } onToken(t); } };
  Native.takePendingInvite().then((r) => take(r.token)).catch(() => {});
  Native.addListener('invite', (d) => take(d.token)).then((h) => { if (alive) off = () => h.remove(); else void h.remove(); }).catch(() => {});
  return () => { alive = false; if (off) void off(); };
}
