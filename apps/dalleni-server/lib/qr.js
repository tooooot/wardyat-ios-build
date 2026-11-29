// رمز QR كـ SVG من مكتبة qrcode-generator (MIT) بلا اعتماديات خارجية
const qrcode = require('./qrcode');
function svg(text, { size = 280, margin = 2 } = {}) {
  const q = qrcode(0, 'M'); q.addData(String(text)); q.make();
  const n = q.getModuleCount(); const cell = 10; const dim = (n + margin * 2) * cell; let p = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${(c + margin) * cell} ${(r + margin) * cell}h${cell}v${cell}h-${cell}z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#fff"/><path d="${p}" fill="#1B2A5E"/></svg>`;
}
// مصفوفة الرمز للتطبيق: سطر لكل صف، و1 للمربع الداكن
function matrix(text) {
  const q = qrcode(0, 'M'); q.addData(String(text)); q.make();
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => (q.isDark(r, c) ? '1' : '0')).join(''));
}
module.exports = { svg, matrix };
