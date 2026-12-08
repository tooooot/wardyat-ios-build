import { L } from '@/i18n/L';
import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import { AuthProviderRoot } from "@/contexts/AuthContext";
import { InviteGate } from "@/components/InviteGate";
import { isNativeApp } from "@/utils/capacitorPush";
import { StoreLanding } from "@/components/StoreLanding";


const queryClient = new QueryClient();

const PageFallback = () => (
  <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
    <div style={{ color: "#666", fontSize: 14 }}>{L("جاري التحميل…")}</div>
  </div>
);

const VisitTracker = () => {
  return null;
};

// الويب لم يعد تطبيقاً: صفحة تدعو لتحميله من المتجرين فقط
// VITE_WEB_APP=1: التطبيق كاملاً على الويب (مطلب المالك 2026-12-05)
const App = () => isNativeApp() || import.meta.env.VITE_WEB_APP === "1" ? (
  <QueryClientProvider client={queryClient}>
    <AuthProviderRoot>
    <VisitTracker />
    <InviteGate />
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<Index />} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
    </AuthProviderRoot>
  </QueryClientProvider>
) : <StoreLanding />;

export default App;
