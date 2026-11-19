package net.wardyat.labn;

import java.util.ArrayList;
import java.util.List;

/** تقطيع الكلمة العربية المشكّلة إلى مقاطع (نفس syllabify في engine.js). */
public final class Syl {
    private Syl() {}
    public static List<String> split(String word) {
        String w = word.replaceAll("[^\\u0621-\\u064A\\u064B-\\u0652\\u0670]", "");
        ArrayList<String> cl = new ArrayList<>();
        for (char ch : w.toCharArray()) { boolean dia = (ch >= 0x064B && ch <= 0x0652) || ch == 0x0670; if (dia) { if (!cl.isEmpty()) cl.set(cl.size() - 1, cl.get(cl.size() - 1) + ch); } else cl.add(String.valueOf(ch)); }
        ArrayList<String> out = new ArrayList<>(); StringBuilder cu = new StringBuilder(); boolean curV = false;
        for (String c : cl) { boolean hv = c.matches(".*[\\u064B-\\u0650\\u0670].*"); if (hv) { if (curV) { out.add(cu.toString()); cu.setLength(0); cu.append(c); } else cu.append(c); curV = true; } else cu.append(c); }
        if (cu.length() > 0) out.add(cu.toString());
        return out;
    }
}
