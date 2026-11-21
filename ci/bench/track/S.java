package net.wardyat.labn;
import java.nio.file.*; import java.util.*;
public class S {
  static int cur(boolean old, String[] R, String[] h) { if (old) return TrackOld.align(R, h, 0).cur; return Track.align(R, h, 0).cur; }
  static int lag(String[] R, boolean old, int from, int to, int skipTo) { // يقرأ 0..from-1 ثم يقفز إلى skipTo
    List<String> h = new ArrayList<>(); for (int i = 0; i < from; i++) h.add(R[i]);
    for (int k = 0; k < to; k++) { h.add(R[skipTo + k]); String[] a = h.toArray(new String[0]);
      int c = cur(old, R, a); if (c >= skipTo + k + 1 - 0 && c >= skipTo) return k + 1; }
    return -1;
  }
  public static void main(String[] a) throws Exception {
    String[] R = Files.readAllLines(Paths.get(a[0])).stream().map(x -> Main.norm(x)[0]).toArray(String[]::new);
    boolean old = a[1].equals("old"); StringBuilder sb = new StringBuilder();
    int[][] cases = {{10, 40}, {20, 70}, {5, 100}, {30, 60}, {40, 90}};
    for (int[] c : cases) sb.append("قفز من " + c[0] + " إلى " + c[1] + ": كلمات لازمة=" + lag(R, old, c[0], 6, c[1]) + " | ");
    // قراءة متتالية بلا أخطاء: المؤشر النهائي
    List<String> h = new ArrayList<>(); for (int i = 0; i < R.length; i++) h.add(R[i]);
    int c = cur(old, R, h.toArray(new String[0]));
    sb.append("\nقراءة كاملة صحيحة: مؤشر=" + c + "/" + R.length);
    // كلمة نشاز وحيدة في آخر المسموع (تجاهل الكلمات السابقة): 
    int fp = 0, tot = 0; for (int p = 5; p < R.length - 12; p += 3) for (int q = 0; q < R.length; q += 7) { if (Math.abs(q - p) < 8) continue;
      List<String> g = new ArrayList<>(); for (int i = 0; i < p; i++) g.add(R[i]); g.add(R[q]); int cc = cur(old, R, g.toArray(new String[0])); tot++; if (cc > p + 5) fp++; }
    sb.append("\nكلمة غريبة وحيدة آخر المسموع: قفزات خاطئة " + fp + " من " + tot);
    System.out.println(a[1] + ": " + sb);
  }
}
