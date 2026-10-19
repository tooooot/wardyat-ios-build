import { useState, useEffect } from 'react';
import { Download, Smartphone, Share, MoreVertical, Plus, Check, Apple, Laptop, Chrome } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallAppPage() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    // Check if already installed
    const checkStandalone = window.matchMedia('(display-mode: standalone)').matches 
      || (window.navigator as any).standalone === true;
    setIsStandalone(checkStandalone);

    // Detect platform
    const userAgent = navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));
    setIsAndroid(/android/.test(userAgent));

    // Listen for install prompt
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    // Listen for app installed
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      
      if (outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
    } catch (error) {
      console.error('Install error:', error);
    }
  };

  // Already installed as standalone
  if (isStandalone) {
    return (
      <div className="space-y-6 pb-6">
        <h2 className="text-xl font-bold text-foreground">تثبيت التطبيق</h2>
        
        <Card className="border-green-500/30 bg-green-500/10">
          <CardContent className="pt-6">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center">
                <Check className="w-8 h-8 text-green-500" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-green-600 dark:text-green-400">التطبيق مثبت بالفعل!</h3>
                <p className="text-sm text-muted-foreground mt-2">
                  أنت تستخدم التطبيق الآن. استمتع بتجربة سلسة بدون متصفح.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-6">
      <h2 className="text-xl font-bold text-foreground">تثبيت التطبيق</h2>

      {/* Quick Install Button (Android/Chrome) */}
      {deferredPrompt && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="pt-6">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="w-16 h-16 bg-primary/20 rounded-full flex items-center justify-center animate-pulse">
                <Download className="w-8 h-8 text-primary" />
              </div>
              <div>
                <h3 className="text-lg font-bold">ثبّت التطبيق الآن!</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  احصل على تجربة أفضل مع إشعارات وسرعة أعلى
                </p>
              </div>
              <Button onClick={handleInstallClick} size="lg" className="gap-2">
                <Download className="w-5 h-5" />
                تثبيت التطبيق
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Installation Instructions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Smartphone className="w-5 h-5" />
            كيفية تثبيت التطبيق
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            هذا التطبيق يمكن تثبيته على جهازك للوصول السريع بدون متصفح، مع دعم العمل بدون إنترنت.
          </p>

          {/* iOS Instructions */}
          <div className={cn(
            "p-4 rounded-lg border",
            isIOS ? "bg-primary/5 border-primary/30" : "bg-muted/50"
          )}>
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-gray-900 dark:bg-gray-100 rounded-lg">
                <Apple className="w-5 h-5 text-white dark:text-gray-900" />
              </div>
              <div>
                <h4 className="font-semibold">iPhone / iPad</h4>
                {isIOS && <span className="text-xs text-primary">(جهازك الحالي)</span>}
              </div>
            </div>
            <ol className="space-y-3 text-sm">
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 bg-primary/20 text-primary rounded-full flex items-center justify-center text-xs font-bold">1</span>
                <div className="flex items-center gap-2">
                  <span>اضغط على زر المشاركة</span>
                  <div className="p-1 bg-blue-500 rounded">
                    <Share className="w-4 h-4 text-white" />
                  </div>
                  <span>في الأسفل</span>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 bg-primary/20 text-primary rounded-full flex items-center justify-center text-xs font-bold">2</span>
                <span>مرر للأسفل واختر "إضافة إلى الشاشة الرئيسية"</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 bg-primary/20 text-primary rounded-full flex items-center justify-center text-xs font-bold">3</span>
                <span>اضغط "إضافة" في الأعلى</span>
              </li>
            </ol>
          </div>

          {/* Android Instructions */}
          <div className={cn(
            "p-4 rounded-lg border",
            isAndroid && !deferredPrompt ? "bg-primary/5 border-primary/30" : "bg-muted/50"
          )}>
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-green-600 rounded-lg">
                <Smartphone className="w-5 h-5 text-white" />
              </div>
              <div>
                <h4 className="font-semibold">Android</h4>
                {isAndroid && <span className="text-xs text-primary">(جهازك الحالي)</span>}
              </div>
            </div>
            {deferredPrompt ? (
              <p className="text-sm text-green-600 dark:text-green-400">
                ✓ يمكنك الضغط على زر "تثبيت التطبيق" أعلاه مباشرة!
              </p>
            ) : (
              <ol className="space-y-3 text-sm">
                <li className="flex items-start gap-3">
                  <span className="flex-shrink-0 w-6 h-6 bg-primary/20 text-primary rounded-full flex items-center justify-center text-xs font-bold">1</span>
                  <div className="flex items-center gap-2">
                    <span>اضغط على القائمة</span>
                    <div className="p-1 bg-muted rounded">
                      <MoreVertical className="w-4 h-4" />
                    </div>
                    <span>في المتصفح</span>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex-shrink-0 w-6 h-6 bg-primary/20 text-primary rounded-full flex items-center justify-center text-xs font-bold">2</span>
                  <div className="flex items-center gap-2">
                    <span>اختر</span>
                    <div className="p-1 bg-muted rounded">
                      <Plus className="w-4 h-4" />
                    </div>
                    <span>"تثبيت التطبيق" أو "إضافة للشاشة الرئيسية"</span>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex-shrink-0 w-6 h-6 bg-primary/20 text-primary rounded-full flex items-center justify-center text-xs font-bold">3</span>
                  <span>اضغط "تثبيت" للتأكيد</span>
                </li>
              </ol>
            )}
          </div>

          {/* Desktop Instructions */}
          <div className={cn(
            "p-4 rounded-lg border",
            !isIOS && !isAndroid ? "bg-primary/5 border-primary/30" : "bg-muted/50"
          )}>
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-blue-600 rounded-lg">
                <Laptop className="w-5 h-5 text-white" />
              </div>
              <div>
                <h4 className="font-semibold">الكمبيوتر (Chrome)</h4>
                {!isIOS && !isAndroid && <span className="text-xs text-primary">(جهازك الحالي)</span>}
              </div>
            </div>
            <ol className="space-y-3 text-sm">
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 bg-primary/20 text-primary rounded-full flex items-center justify-center text-xs font-bold">1</span>
                <span>ابحث عن أيقونة التثبيت في شريط العنوان</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 bg-primary/20 text-primary rounded-full flex items-center justify-center text-xs font-bold">2</span>
                <span>اضغط عليها واختر "تثبيت"</span>
              </li>
            </ol>
          </div>
        </CardContent>
      </Card>

      {/* Benefits */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">مميزات التطبيق المثبت</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3">
            {[
              { icon: '🚀', text: 'سرعة فتح أعلى بدون انتظار المتصفح' },
              { icon: '📱', text: 'أيقونة مباشرة على شاشتك الرئيسية' },
              { icon: '🔔', text: 'إشعارات فورية للتذكيرات' },
              { icon: '📶', text: 'يعمل بدون إنترنت' },
              { icon: '🎨', text: 'تجربة شاشة كاملة بدون عناصر المتصفح' },
            ].map((benefit, i) => (
              <li key={i} className="flex items-center gap-3 text-sm">
                <span className="text-xl">{benefit.icon}</span>
                <span>{benefit.text}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
