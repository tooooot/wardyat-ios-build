package net.wardyat.labn;

/** تتبّع المؤشر المعتمد (من المختبر): يقفز مع القارئ أماماً وخلفاً. 0 لم يُقرأ، 1 صحيحة، 2 مشكوك، 3 خطأ مؤكد (أحمر فقط إن جاور أخضرين). */
public final class Track {
    private Track() {}
    public static final class Res { public int[] st; public int cur; }
    public static Res align(String[] R, String[] h, int fc) {
        int n = R.length, m = h.length; int[] st = new int[n]; int c = 0, j = 0;
        while (j < m) {
            String w = h[j], nx = j + 1 < m ? h[j + 1] : null; int p = -1;
            for (int q = c; q < Math.min(n, c + 5); q++) if (Main.eq(R[q], w)) { p = q; break; }
            if (p < 0) for (int q = 0; q < n; q++) {
                if (q >= c && q < c + 5) continue;
                if (!Main.eq(R[q], w)) continue;
                boolean conf = nx != null && q + 1 < n && Main.near(R[q + 1], nx);
                // قفزة بعيدة تحتاج تأكيد الكلمة التالية؛ حُذفت قاعدة «كلمة فريدة أخيرة» لأنها تقفز خطأً (قياس 2026-11-21: 202 من 624 قفزة خاطئة)
                if (conf) { p = q; break; }
            }
            if (p >= 0) { if (p >= c && p - c <= 2) for (int g = c; g < p; g++) if (st[g] == 0) st[g] = 2; st[p] = 1; c = p + 1; j++; continue; }
            int q2 = -1; for (int q = c; q < Math.min(n, c + 3); q++) if (Main.near(R[q], w)) { q2 = q; break; }
            if (q2 >= 0) { if (q2 - c <= 2) for (int g = c; g < q2; g++) if (st[g] == 0) st[g] = 2; st[q2] = 2; c = q2 + 1; j++; continue; }
            if (c < n && !(nx != null && Main.near(R[c], nx))) { st[c] = j < fc ? 3 : 2; c++; }
            j++;
        }
        for (int k = 0; k < n; k++) if (st[k] == 3 && !(k > 0 && st[k - 1] == 1 && k < n - 1 && st[k + 1] == 1)) st[k] = 2;
        Res r = new Res(); r.st = st; r.cur = c; return r;
    }
    /** مؤشر عائم ينساب بدل القفز كلمة كلمة (نفس TlFlow في ثبات). */
    public static final class Flow {
        double c = 0, d = 0, tc = 0, t = 0, v = 2.4; java.util.ArrayList<double[]> hist = new java.util.ArrayList<>();
        public void reset() { c = d = tc = t = 0; v = 2.4; hist.clear(); }
        public double step(double cNow, double now) {
            if (t == 0) { t = now; tc = now; c = cNow; d = Math.max(d, cNow); hist.clear(); hist.add(new double[]{now, cNow}); return d; }
            double dt = Math.max(0, Math.min(0.25, now - t)); t = now;
            if (cNow > c) {
                c = cNow; tc = now; hist.add(new double[]{now, cNow}); while (hist.size() > 1 && now - hist.get(0)[0] > 4) hist.remove(0);
                double[] h0 = hist.get(0); double dtw = now - h0[0];
                if (dtw > 0.6 && cNow > h0[1]) v = Math.max(0.6, Math.min(6, 0.5 * v + 0.5 * ((cNow - h0[1]) / dtw)));
            } else if (cNow < c) { c = cNow; hist.clear(); hist.add(new double[]{now, cNow}); d = Math.min(d, cNow); tc = now; }
            boolean idle = now - tc > 2.6;
            double cap = Math.min(3.5, Math.max(1.25, 0.5 + 0.6 * v)), ahead = idle ? 0.3 : Math.min(cap, v * (now - tc)), lead = 0.8 + 0.35 * v, target = c + ahead + lead;
            if (target > d) { double move = (target - d) * (1 - Math.exp(-dt / 0.16)); d = Math.min(target, d + Math.min(move, 9 * dt)); }
            return d;
        }
    }
}
