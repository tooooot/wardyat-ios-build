import { useState, useEffect } from 'react';
import { Download, X, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const PROMPT_DISMISSED_KEY = 'pwa_prompt_dismissed';
const PROMPT_DELAY_DAYS = 3; // إعادة إظهار المطالبة بعد 3 أيام

export const PWAInstallPrompt = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    // Check if already installed as PWA
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches
      || (window.navigator as any).standalone === true;
    
    if (isStandalone) {
      setIsInstalled(true);
      return;
    }

    // Check if user dismissed the prompt recently
    const dismissedData = localStorage.getItem(PROMPT_DISMISSED_KEY);
    if (dismissedData) {
      const { timestamp } = JSON.parse(dismissedData);
      const daysSinceDismissed = (Date.now() - timestamp) / (1000 * 60 * 60 * 24);
      if (daysSinceDismissed < PROMPT_DELAY_DAYS) {
        return;
      }
    }

    // Check for iOS
    const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    setIsIOS(iOS);

    if (iOS) {
      // Show iOS install instructions after a short delay
      const timer = setTimeout(() => {
        setShowPrompt(true);
      }, 2000);
      return () => clearTimeout(timer);
    }

    // Listen for beforeinstallprompt event (Chrome, Edge, etc.)
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      // Show prompt after a short delay
      setTimeout(() => {
        setShowPrompt(true);
      }, 2000);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Check if already installed
    window.addEventListener('appinstalled', () => {
      setIsInstalled(true);
      setShowPrompt(false);
    });

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;

    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      
      if (outcome === 'accepted') {
        setIsInstalled(true);
      }
      
      setDeferredPrompt(null);
      setShowPrompt(false);
    } catch (error) {
      console.error('Error installing PWA:', error);
    }
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    localStorage.setItem(PROMPT_DISMISSED_KEY, JSON.stringify({ timestamp: Date.now() }));
  };

  if (isInstalled || !showPrompt) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-4 bg-black/50 animate-fade-in">
      <div className="w-full max-w-md bg-card rounded-2xl shadow-2xl border border-border overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="bg-gradient-to-r from-primary to-primary/80 p-4 flex items-center justify-between">
          <div className="flex items-center gap-3 text-primary-foreground">
            <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
              <Smartphone className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-bold text-lg">تثبيت التطبيق</h3>
              <p className="text-sm opacity-90">للوصول السريع</p>
            </div>
          </div>
          <button
            onClick={handleDismiss}
            className="p-2 hover:bg-white/20 rounded-full transition-colors"
          >
            <X className="w-5 h-5 text-primary-foreground" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          <p className="text-muted-foreground text-center">
            ثبّت تقويم العمليات على جهازك للوصول السريع والحصول على الإشعارات
          </p>

          {isIOS ? (
            <div className="bg-muted rounded-xl p-4 space-y-3">
              <p className="font-medium text-center">خطوات التثبيت على iOS:</p>
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-3 p-2 bg-background rounded-lg">
                  <span className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-xs font-bold">1</span>
                  <span>اضغط على زر المشاركة <span className="inline-block px-1.5 py-0.5 bg-muted rounded text-xs">⎙</span> في الأسفل</span>
                </div>
                <div className="flex items-center gap-3 p-2 bg-background rounded-lg">
                  <span className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-xs font-bold">2</span>
                  <span>اختر "إضافة إلى الشاشة الرئيسية"</span>
                </div>
                <div className="flex items-center gap-3 p-2 bg-background rounded-lg">
                  <span className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-xs font-bold">3</span>
                  <span>اضغط "إضافة"</span>
                </div>
              </div>
            </div>
          ) : deferredPrompt ? (
            <Button
              onClick={handleInstall}
              className="w-full gap-2 h-12 text-base"
              size="lg"
            >
              <Download className="w-5 h-5" />
              تثبيت التطبيق الآن
            </Button>
          ) : (
            <div className="bg-muted rounded-xl p-4 text-center">
              <p className="text-sm text-muted-foreground">
                افتح التطبيق من متصفح Chrome أو Edge للتثبيت
              </p>
            </div>
          )}

          <button
            onClick={handleDismiss}
            className="w-full text-center text-sm text-muted-foreground hover:text-foreground transition-colors py-2"
          >
            لاحقًا
          </button>
        </div>
      </div>
    </div>
  );
};
