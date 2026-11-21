package net.wardyat.labn;
import java.nio.file.*; import java.util.*;
public class H {
  public static void main(String[] a) throws Exception {
    String[] R = Files.readAllLines(Paths.get(a[0])).stream().map(x -> Main.norm(x)[0]).toArray(String[]::new);
    boolean old = a[1].equals("old");
    List<String> seq = Files.readAllLines(Paths.get(a[2]));
    int prev = 0, jumps = 0, retreats = 0, maxc = 0; StringBuilder path = new StringBuilder();
    for (String t : seq) { String[] h = Main.norm(t);
      int c = old ? TrackOld.align(R, h, 0).cur : Track.align(R, h, 0).cur;
      if (c > prev + 5) jumps++; if (c < prev) retreats++; maxc = Math.max(maxc, c); path.append(c).append(' '); prev = c; }
    System.out.println(a[2].replaceAll(".*seq_", "") + " " + a[1] + " n=" + seq.size() + " final=" + prev + " max=" + maxc + " fwdJump>5=" + jumps + " retreats=" + retreats);
    if (a.length > 3) System.out.println(path);
  }
}
