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

// Lazy-load admin + external notification pages — ~70KB+ saved for normal users
const ExternalNotification = lazy(() => import("./pages/ExternalNotification"));

const queryClient = new QueryClient();

const PageFallback = () => (
  <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
    <div style={{ color: "#666", fontSize: 14 }}>جاري التحميل…</div>
  </div>
);

const VisitTracker = () => {
  return null;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProviderRoot>
    <VisitTracker />
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/external-notification" element={<ExternalNotification />} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
    </AuthProviderRoot>
  </QueryClientProvider>
);

export default App;
