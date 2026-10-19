import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./i18n"; // initialize i18n before App renders

// Apply saved language direction immediately to avoid FOUC
const savedLang = (() => {
  try { return localStorage.getItem("petro_lang") || "ar"; } catch { return "ar"; }
})();
document.documentElement.lang = savedLang;
document.documentElement.dir = savedLang === "en" ? "ltr" : "rtl";

// لا عامل خدمة بعد الآن (الويب صفحة تحميل فقط): أزل أي عامل قديم ومخبأه
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
  if ('caches' in window) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});
}

createRoot(document.getElementById("root")!).render(<App />);
