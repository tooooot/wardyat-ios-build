package net.wardyat.labn;

import android.content.Context;
import android.graphics.*;
import android.view.MotionEvent;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** صفحة مصحف المدينة (15 سطراً) بخط الصفحة: أسطر مضبوطة العرض، غسل ذهبي ينساب مع القارئ، وكلمات حمراء/مشكوكة. بلا نص مسموع. */
public class MushafView extends View {
    public static final class W { public String key; public int idx; public String glyph; public boolean marker; public int e = -1; float x0, x1; }
    public static final class Ln { int row; List<W> ws = new ArrayList<>(); boolean center; String kind = "line", text = ""; int a = -1, b = -1; }
    public interface Tap { void word(W w, boolean longPress); }

    private final Paint wp = new Paint(Paint.ANTI_ALIAS_FLAG), tp = new Paint(Paint.ANTI_ALIAS_FLAG), fp = new Paint(Paint.ANTI_ALIAS_FLAG), lp = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final List<Ln> lines = new ArrayList<>(); private int rows = 15; private String surahName = "", juz = "", pageNo = "";
    private int[] st = new int[0]; private double d = 0; private boolean live = false;
    private float fs, rowH, top, padX; private Tap tap; private Typeface pageTf;
    private long downAt; private float dx, dy;

    private float fs0() { return fs * 0.14f; }
    public MushafView(Context c) { super(c); setLayerType(LAYER_TYPE_HARDWARE, null); Ds.init(c); }
    public void setTap(Tap t) { tap = t; }
    public void setLive(boolean l) { live = l; invalidate(); }
    public void setState(int[] s) { st = s; invalidate(); }
    public void setPointer(double dd) { d = dd; invalidate(); }

    /** data = ملف الصفحة؛ E سيُملأ فيه W.e من خارج الفئة. */
    public void setPage(JSONObject data, Typeface tf, String surah, String juzTxt, int page, JSONObject banNames) throws Exception {
        pageTf = tf; surahName = surah; juz = juzTxt; pageNo = String.valueOf(page); lines.clear(); rows = data.optInt("last", 15);
        JSONObject ls = data.getJSONObject("lines"); JSONArray ban = data.optJSONArray("banners"), bis = data.optJSONArray("bism");
        for (int r = 1; r <= rows; r++) {
            Ln l = new Ln(); l.row = r;
            boolean done = false;
            if (ban != null) for (int i = 0; i < ban.length(); i++) { JSONObject b = ban.getJSONObject(i); if (b.optInt("line") == r) { l.kind = "ban"; l.text = "سورة " + b.optString("name"); done = true; } }
            if (!done && bis != null) for (int i = 0; i < bis.length(); i++) if (bis.getInt(i) == r) { l.kind = "bism"; l.text = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ"; done = true; }
            if (!done) {
                JSONArray ws = ls.optJSONArray(String.valueOf(r)); if (ws == null) ws = new JSONArray();
                for (int i = 0; i < ws.length(); i++) { JSONArray a = ws.getJSONArray(i); W w = new W(); w.key = a.getString(0); w.idx = a.getInt(1); w.glyph = a.getString(2); w.marker = a.optInt(3) != 0; l.ws.add(w); }
                if (!l.ws.isEmpty() && l.ws.get(l.ws.size() - 1).marker) { String[] kv = l.ws.get(l.ws.size() - 1).key.split(":"); l.center = false; }
            }
            lines.add(l);
        }
        requestLayout(); invalidate();
    }
    public List<Ln> lines() { return lines; }
    public void markCenter(int row, boolean c) { for (Ln l : lines) if (l.row == row) l.center = c; }
    public void indexLine(int row, int a, int b) { for (Ln l : lines) if (l.row == row) { l.a = a; l.b = b; } }

    @Override protected void onDraw(Canvas cv) {
        int VW = getWidth(), H = getHeight(); if (VW == 0 || H == 0 || pageTf == null) return;
        float pad = Ds.dp(getContext(), 10); padX = pad + Ds.dp(getContext(), 4);
        // ورق المصحف
        Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG); bg.setColor(Color.parseColor("#f9f1d8")); cv.drawRoundRect(new RectF(0, 0, VW, H), Ds.dp(getContext(), 6), Ds.dp(getContext(), 6), bg);
        bg.setStyle(Paint.Style.STROKE); bg.setStrokeWidth(Ds.dp(getContext(), 1)); bg.setColor(Color.parseColor("#c9a447")); cv.drawRoundRect(new RectF(Ds.dp(getContext(), 4), Ds.dp(getContext(), 4), VW - Ds.dp(getContext(), 4), H - Ds.dp(getContext(), 4)), 3, 3, bg);
        padX += fs0(); float avail = VW - 2 * padX;
        // خط يتسع لأعرض سطر وارتفاع الصفحة
        wp.setTypeface(pageTf); wp.setSubpixelText(true); wp.setLinearText(true); wp.setTextSize(100); float widest = 1;
        for (Ln l : lines) if (l.kind.equals("line")) { float s = 0; for (W w : l.ws) s += wp.measureText(w.glyph); widest = Math.max(widest, s * 1.0f); }
        float headH = 0, footH = 0;
        float fsW = 100 * avail * 0.91f / widest;
        float fsH0 = (H - Ds.dp(getContext(), 54)) / (rows * 1.72f);
        fs = Math.min(fsW, fsH0); wp.setTextSize(fs);
        headH = fs * 0.95f; footH = fs * 1.05f; rowH = (H - headH - footH - Ds.dp(getContext(), 14)) / rows; top = headH + Ds.dp(getContext(), 8);
        // رأس الصفحة
        tp.setTypeface(Ds.NASKH_B); tp.setTextSize(fs * 0.62f); tp.setColor(Color.parseColor("#7a5a12"));
        tp.setTextAlign(Paint.Align.RIGHT); cv.drawText("سورة " + surahName, VW - padX, headH, tp); tp.setTextAlign(Paint.Align.LEFT); cv.drawText("الجزء " + juz, padX, headH, tp);
        lp.setColor(Color.parseColor("#66c9a447")); lp.setStrokeWidth(2); cv.drawLine(padX, headH + Ds.dp(getContext(), 5), VW - padX, headH + Ds.dp(getContext(), 5), lp);
        // الأسطر
        for (Ln l : lines) {
            float y0 = top + (l.row - 1) * rowH, yc = y0 + rowH / 2f, base = yc - (wp.ascent() + wp.descent()) / 2f;
            if (l.kind.equals("ban")) {
                Paint b = new Paint(Paint.ANTI_ALIAS_FLAG); b.setStyle(Paint.Style.STROKE); b.setStrokeWidth(Ds.dp(getContext(), 2)); b.setColor(Color.parseColor("#a67c1a"));
                cv.drawRoundRect(new RectF(padX, y0 + rowH * 0.06f, VW - padX, y0 + rowH * 0.94f), 8, 8, b);
                tp.setTypeface(Ds.NASKH_B); tp.setTextSize(fs * 1.05f); tp.setColor(Color.parseColor("#3b2a06")); tp.setTextAlign(Paint.Align.CENTER); cv.drawText(l.text, VW / 2f, yc + tp.getTextSize() * 0.3f, tp); continue;
            }
            if (l.kind.equals("bism")) { tp.setTypeface(Ds.NASKH); tp.setTextSize(fs * 0.95f); tp.setColor(Color.parseColor("#1c1a14")); tp.setTextAlign(Paint.Align.CENTER); cv.drawText(l.text, VW / 2f, yc + tp.getTextSize() * 0.3f, tp); continue; }
            int n = l.ws.size(); if (n == 0) continue;
            float sum = 0; float[] wd = new float[n]; for (int i = 0; i < n; i++) { wd[i] = wp.measureText(l.ws.get(i).glyph); sum += wd[i]; }
            float gap = l.center ? fs * 0.3f : (n > 1 ? Math.max(0, (avail - sum) / (n - 1)) : 0), x = l.center ? (VW + sum + gap * (n - 1)) / 2f : VW - padX;
            for (int i = 0; i < n; i++) { W w = l.ws.get(i); w.x1 = x; w.x0 = x - wd[i]; x -= wd[i] + gap; }
            // الغسل الذهبي: من أول كلمة في السطر إلى موضع المؤشر
            if (l.a >= 0 && d > l.a) {
                W fw = null, lw = null; for (W w : l.ws) if (w.e >= 0) { if (fw == null) fw = w; lw = w; }
                if (fw != null) {
                    float xs = fw.x1, xe; boolean cur = false;
                    if (d >= l.b + 1) xe = lw.x0;
                    else { int i = (int) Math.min(l.b, Math.floor(d)); W r = null, nxt = null; for (int k = 0; k < n; k++) { W w = l.ws.get(k); if (w.e == i) { r = w; for (int q = k + 1; q < n; q++) if (l.ws.get(q).e >= 0) { nxt = l.ws.get(q); break; } } } if (r == null) r = fw; float nr = nxt != null ? nxt.x1 : r.x0; xe = r.x1 - (float) (d - i) * (r.x1 - nr); cur = true; }
                    fp.setColor(cur && live ? Color.argb(77, 200, 150, 46) : Color.argb(36, 200, 150, 46)); cv.drawRoundRect(new RectF(Math.max(Ds.dp(getContext(), 6), Math.min(xe, xs)), y0 + rowH * 0.08f, Math.min(VW - Ds.dp(getContext(), 6), xs + 4), y0 + rowH * 0.92f), 12, 12, fp);
                }
            }
            for (int i = 0; i < n; i++) {
                W w = l.ws.get(i); int s = w.e >= 0 && w.e < st.length ? st[w.e] : 0; int col = Color.parseColor("#1c1a14");
                if (live && curE >= 0 && w.e == curE) { Paint pc = new Paint(Paint.ANTI_ALIAS_FLAG); boolean jm = System.currentTimeMillis() < jumpUntil; pc.setColor(jm ? Color.argb(175, 255, 190, 60) : Color.argb(95, 255, 205, 90)); float ex = jm ? fs * 0.1f : fs * 0.04f; cv.drawRoundRect(new RectF(w.x0 - ex, y0 + rowH * (jm ? 0.04f : 0.1f), w.x1 + ex, y0 + rowH * (jm ? 0.96f : 0.9f)), 12, 12, pc); }
                if (playKey != null && !w.marker && playKey.equals(w.key) && w.idx >= playA && w.idx <= playB) { Paint pg = new Paint(Paint.ANTI_ALIAS_FLAG); pg.setColor(Color.argb(70, 46, 158, 91)); cv.drawRoundRect(new RectF(w.x0 - fs * 0.05f, y0 + rowH * 0.1f, w.x1 + fs * 0.05f, y0 + rowH * 0.9f), 10, 10, pg); }
                if (s == 3) col = Ds.BAD; else if (s == 2) col = Color.parseColor("#8d6a2a");
                wp.setColor(col); wp.setFakeBoldText(s == 3); cv.drawText(w.glyph, w.x0, base, wp); wp.setFakeBoldText(false);
                if (s == 2) { Paint u = new Paint(Paint.ANTI_ALIAS_FLAG); u.setColor(Color.parseColor("#d9822b")); u.setStrokeWidth(3); u.setPathEffect(new DashPathEffect(new float[]{4, 5}, 0)); cv.drawLine(w.x0 + 4, base + fs * 0.32f, w.x1 - 4, base + fs * 0.32f, u); }
            }
        }
        // رقم الصفحة
        float cy = H - footH * 0.55f; Paint pill = new Paint(Paint.ANTI_ALIAS_FLAG); pill.setColor(Color.parseColor("#f6e9bd")); tp.setTypeface(Ds.READEX); tp.setTextSize(fs * 0.6f); tp.setTextAlign(Paint.Align.CENTER); float pw = tp.measureText(pageNo) + fs * 1.1f;
        cv.drawRoundRect(new RectF(VW / 2f - pw / 2, cy - fs * 0.45f, VW / 2f + pw / 2, cy + fs * 0.45f), 40, 40, pill); tp.setColor(Color.parseColor("#7a5a12")); cv.drawText(pageNo, VW / 2f, cy + fs * 0.2f, tp);
    }

    private int curE = -1; private long jumpUntil = 0;
    public void setCur(int e, boolean jump) { curE = e; if (jump) { jumpUntil = System.currentTimeMillis() + 1100; postInvalidateDelayed(1150); } invalidate(); }
    private String playKey; private int playA, playB;
    public void setPlay(String key, int a, int b) { playKey = key; playA = a; playB = b; invalidate(); }
    @Override public boolean onTouchEvent(MotionEvent e) {
        if (e.getAction() == MotionEvent.ACTION_DOWN) { downAt = System.currentTimeMillis(); dx = e.getX(); dy = e.getY(); return true; }
        if (e.getAction() == MotionEvent.ACTION_UP && tap != null) {
            if (Math.abs(e.getX() - dx) > 30 || Math.abs(e.getY() - dy) > 30) return true;
            boolean lng = System.currentTimeMillis() - downAt > 450; int row = (int) Math.floor((e.getY() - top) / rowH) + 1;
            W best = null; float bd = 1e9f; for (Ln l : lines) if (l.row == row) for (W w : l.ws) if (!w.marker) { float c = (w.x0 + w.x1) / 2f, d = e.getX() >= w.x0 && e.getX() <= w.x1 ? 0 : Math.min(Math.abs(e.getX() - w.x0), Math.abs(e.getX() - w.x1)); if (d < bd) { bd = d; best = w; } }
            if (best != null && bd < fs * 0.9f) { android.util.Log.d("LABN", "tap " + best.key + " #" + best.idx + (lng ? " long" : "")); performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY); tap.word(best, lng); }
        }
        return true;
    }
}
