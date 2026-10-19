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

createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./i18n"; // initialize i18n before App renders

// Apply saved language direction immediately to avoid FOUC
const savedLang = (() => {
  try { return localStorage.getItem("petro_lang") || "ar"; } catch { return "ar"; }
})();
document.documentElement.lang = savedLang;
document.documentElement.dir = savedLang === "en" ? "ltr" : "rtl";

// Register service worker for push notifications
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => {
        console.log('[PWA] Service Worker registered:', registration.scope);
        
        // Check for updates periodically
        setInterval(() => {
          registration.update();
        }, 60 * 60 * 1000); // Every hour
      })
      .catch((error) => {
        console.error('[PWA] Service Worker registration failed:', error);
      });
  });
}

createRoot(document.getElementById("root")!).render(<App />);
