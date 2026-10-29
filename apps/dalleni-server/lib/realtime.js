// دفع لحظي (Server-Sent Events): العميل والفني والموظف يتلقون الأحداث فور وقوعها بدل الاستطلاع كل بضع ثوانٍ.
// الدخول بتذكرة قصيرة العمر (تُستعمل مرة) حتى لا يظهر رمز الجلسة في الروابط والسجلات.
const crypto = require('crypto');

const clients = new Map();            // userId -> Set(res)
const staffIds = new Set();           // مستخدمون موظفون متصلون
const tickets = new Map();            // ticket -> { userId, staff, exp }
const stats = { emitted: 0, connects: 0 };

function issueTicket(userId, staff) {
  const t = crypto.randomBytes(18).toString('hex');
  tickets.set(t, { userId, staff: !!staff, exp: Date.now() + 60000 });
  for (const [k, v] of tickets) if (v.exp < Date.now()) tickets.delete(k);
  return t;
}

function connect(ticket, res) {
  const tk = tickets.get(ticket); tickets.delete(ticket);
  if (!tk || tk.exp < Date.now()) return false;
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
  res.write(`retry: 2000\nevent: hello\ndata: ${JSON.stringify({ at: Date.now() })}\n\n`);
  if (!clients.has(tk.userId)) clients.set(tk.userId, new Set());
  clients.get(tk.userId).add(res);
  if (tk.staff) staffIds.add(tk.userId);
  stats.connects++;
  res.on('close', () => {
    const set = clients.get(tk.userId); if (!set) return;
    set.delete(res); if (!set.size) { clients.delete(tk.userId); staffIds.delete(tk.userId); }
  });
  return true;
}

function write(res, type, data) { try { res.write(`event: ${type}\ndata: ${JSON.stringify({ ...data, _at: Date.now() })}\n\n`); stats.emitted++; } catch (_) {} }
function emit(userId, type, data) { const set = clients.get(userId); if (set) for (const r of set) write(r, type, data); }
function emitStaff(type, data) { for (const id of staffIds) emit(id, type, data); }
const isOnline = (userId) => clients.has(userId);
const counts = () => ({ users: clients.size, staff: staffIds.size, connections: [...clients.values()].reduce((a, s) => a + s.size, 0), ...stats });

// نبض كل 20 ثانية: يمنع إغلاق الوسطاء (Cloudflare/Traefik) للاتصال الخامل
let beat = null;
function startHeartbeat() { if (beat) return; beat = setInterval(() => { for (const set of clients.values()) for (const r of set) { try { r.write(': ping\n\n'); } catch (_) {} } }, 20000); beat.unref && beat.unref(); }
startHeartbeat();

module.exports = { issueTicket, connect, emit, emitStaff, isOnline, counts, clients };
