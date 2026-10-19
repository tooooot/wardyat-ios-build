import { useState, useEffect } from 'react';
import { Bell, BellOff, Check, Loader2, Copy, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import {
  isPushSupported,
  getNotificationPermission,
  subscribeToPush,
  unsubscribeFromPush,
  getCurrentSubscription,
  getDeviceIdPublic,
  copyDeviceIdToClipboard,
} from '@/utils/webPushSubscription';
import { supabase } from '@/integrations/supabase/client';

interface FootballPushSettingsProps {
  shiftGroup: string;
}

export function FootballPushSettings({ shiftGroup }: FootballPushSettingsProps) {
  const [isSupported, setIsSupported] = useState(true);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);

  useEffect(() => {
    loadVapidKeyAndCheck();
  }, []);

  const loadVapidKeyAndCheck = async () => {
    setIsLoading(true);
    try {
      // Fetch VAPID public key from app_settings
      const { data: settings } = await supabase
        .from('app_settings')
        .select('setting_value')
        .eq('setting_key', 'vapid_public_key')
        .maybeSingle();

      if (settings?.setting_value) {
        const key = typeof settings.setting_value === 'string' 
          ? settings.setting_value 
          : String(settings.setting_value);
        setVapidPublicKey(key);
      }

      // Check push support
      const supported = isPushSupported();
      setIsSupported(supported);
      
      if (!supported) {
        setIsLoading(false);
        return;
      }

      const perm = getNotificationPermission();
      setPermission(perm);

      const subscription = await getCurrentSubscription();
      setIsSubscribed(subscription.subscribed);
      if (subscription.playerName) {
        setPlayerName(subscription.playerName);
      }
    } catch (error) {
      console.error('Error loading settings:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggle = async (enabled: boolean) => {
    if (!vapidPublicKey) {
      toast({
        title: 'خطأ في الإعدادات',
        description: 'مفتاح VAPID غير متوفر',
        variant: 'destructive',
      });
      return;
    }

    setIsSaving(true);
    try {
      if (enabled) {
        const success = await subscribeToPush(
          shiftGroup,
          playerName || 'لاعب',
          vapidPublicKey
        );
        
        if (success) {
          setIsSubscribed(true);
          toast({
            title: '✅ تم تفعيل الإشعارات',
            description: 'ستصلك إشعارات فورية عند إنشاء تجمع كورة',
          });
        } else {
          toast({
            title: '❌ فشل تفعيل الإشعارات',
            description: 'يرجى السماح بالإشعارات من إعدادات المتصفح',
            variant: 'destructive',
          });
        }
      } else {
        const success = await unsubscribeFromPush();
        if (success) {
          setIsSubscribed(false);
          toast({
            title: 'تم إلغاء الإشعارات',
            description: 'لن تصلك إشعارات الكورة بعد الآن',
          });
        }
      }
    } catch (error) {
      console.error('Error toggling subscription:', error);
      toast({
        title: 'حدث خطأ',
        description: 'يرجى المحاولة مرة أخرى',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateName = async () => {
    if (!isSubscribed || !playerName.trim() || !vapidPublicKey) return;
    
    setIsSaving(true);
    try {
      const success = await subscribeToPush(
        shiftGroup,
        playerName.trim(),
        vapidPublicKey
      );
      
      if (success) {
        toast({
          title: '✅ تم تحديث الاسم',
          description: `اسمك الآن: ${playerName}`,
        });
      }
    } catch (error) {
      console.error('Error updating name:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendTestNotification = async () => {
    const deviceId = getDeviceIdPublic();
    if (!deviceId) {
      toast({
        title: 'خطأ',
        description: 'لم يتم العثور على معرف الجهاز',
        variant: 'destructive',
      });
      return;
    }

    setIsSendingTest(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-push-notification', {
        body: {
          title: '🧪 إشعار تجريبي',
          body: 'هذا إشعار تجريبي - الإشعارات تعمل بشكل صحيح! ✅',
          testDeviceId: deviceId,
          data: { type: 'test', url: '/football' }
        }
      });

      if (error) throw error;

      const sent = (data as any)?.sent ?? 0;
      const failed = (data as any)?.failed ?? 0;

      if (sent <= 0) {
        toast({
          title: '❌ لم يتم إرسال الإشعار',
          description: (data as any)?.message || `فشل الإرسال (${failed})`,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: '✅ تم إرسال الإشعار',
        description: `تم الإرسال إلى جهازك (فشل: ${failed})`,
      });
    } catch (error) {
      console.error('Error sending test notification:', error);
      toast({
        title: '❌ فشل إرسال الإشعار',
        description: 'تحقق من اتصال الإنترنت وحاول مرة أخرى',
        variant: 'destructive',
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-4">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!isSupported) {
    return (
      <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20">
        <div className="flex items-center gap-3">
          <BellOff className="w-5 h-5 text-destructive" />
          <div>
            <p className="font-medium text-destructive">الإشعارات غير مدعومة</p>
            <p className="text-sm text-muted-foreground">
              متصفحك لا يدعم الإشعارات الفورية. جرب Chrome أو Safari.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!vapidPublicKey) {
    return (
      <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
        <div className="flex items-center gap-3">
          <BellOff className="w-5 h-5 text-amber-500" />
          <p className="text-sm text-amber-700 dark:text-amber-400">
            إعدادات الإشعارات غير مكتملة. يرجى التواصل مع المدير.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Enable/Disable Toggle */}
      <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/50 border border-border">
        <div className="flex items-center gap-3">
          {isSubscribed ? (
            <Bell className="w-5 h-5 text-green-500" />
          ) : (
            <BellOff className="w-5 h-5 text-muted-foreground" />
          )}
          <div>
            <p className="font-medium text-foreground">إشعارات تجمعات الكورة</p>
            <p className="text-sm text-muted-foreground">
              {isSubscribed 
                ? 'ستصلك إشعارات على جوالك' 
                : 'فعّل لاستلام إشعارات فورية'}
            </p>
          </div>
        </div>
        <Switch
          checked={isSubscribed}
          onCheckedChange={handleToggle}
          disabled={isSaving}
        />
      </div>

      {/* Player Name Input */}
      {isSubscribed && (
        <div className="p-4 rounded-xl bg-secondary/50 border border-border space-y-3">
          <Label className="font-medium text-foreground">اسم اللاعب</Label>
          <div className="flex gap-2">
            <Input
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="اكتب اسمك هنا..."
              className="flex-1"
              dir="rtl"
            />
            <Button 
              size="icon"
              onClick={handleUpdateName}
              disabled={isSaving || !playerName.trim()}
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
            </Button>
          </div>
        </div>
      )}

      {/* Test Notification Button */}
      {isSubscribed && (
        <div className="p-4 rounded-xl bg-primary/10 border border-primary/20">
          <div className="flex items-center justify-between gap-3">
            <div className="flex-1">
              <p className="font-medium text-foreground text-sm">اختبار الإشعارات</p>
              <p className="text-xs text-muted-foreground">
                أرسل إشعار تجريبي لجهازك للتأكد من عمل الإشعارات
              </p>
            </div>
            <Button
              variant="default"
              size="sm"
              onClick={handleSendTestNotification}
              disabled={isSendingTest}
              className="shrink-0"
            >
              {isSendingTest ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Send className="w-4 h-4 ml-1" />
                  اختبار
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* iOS PWA Notice */}
      {permission !== 'granted' && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
          <p className="text-sm text-amber-700 dark:text-amber-400">
            💡 لاستلام الإشعارات على iOS، يجب تثبيت التطبيق على الشاشة الرئيسية أولاً.
          </p>
        </div>
      )}
    </div>
  );
}
