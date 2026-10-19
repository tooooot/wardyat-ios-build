import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { 
  Send, 
  Bell, 
  Smartphone, 
  Users, 
  CheckCircle, 
  Loader2,
  Link as LinkIcon,
  MessageSquare,
  Type
} from "lucide-react";

import { SHIFT_GROUPS, type ShiftGroup } from "./constants";

type SendMode = "broadcast" | "test_device";

type ExternalPushPayload = {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  data?: Record<string, unknown>;
  targetShifts?: string[];
  testDeviceId?: string;
};

function buildPayload(params: {
  title: string;
  body: string;
  url: string;
  selectedShifts: ShiftGroup[];
  mode: SendMode;
  testDeviceId: string;
}): ExternalPushPayload {
  const payload: ExternalPushPayload = {
    title: params.title.trim(),
    body: params.body.trim(),
    icon: "/icons/icon-192x192.png",
    badge: "/icons/icon-96x96.png",
    data: {
      type: "external_notification",
      url: params.url.trim() || "/",
      createdAt: new Date().toISOString(),
    },
  };

  if (params.mode === "test_device") {
    payload.testDeviceId = params.testDeviceId.trim();
  } else if (params.selectedShifts.length > 0) {
    payload.targetShifts = [...params.selectedShifts];
  }

  return payload;
}

export default function ExternalNotificationApp() {
  const [title, setTitle] = useState("📢 إشعار خارجي");
  const [body, setBody] = useState("اكتب رسالة الإشعار هنا...");
  const [url, setUrl] = useState("/");
  const [mode, setMode] = useState<SendMode>("broadcast");
  const [testDeviceId, setTestDeviceId] = useState("");
  const [selected, setSelected] = useState<Record<ShiftGroup, boolean>>({
    A: false,
    B: false,
    C: false,
    D: false,
  });
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const selectedShifts = useMemo(
    () => SHIFT_GROUPS.filter((s) => selected[s]),
    [selected]
  );

  async function handleSend() {
    const safeTitle = title.trim();
    const safeBody = body.trim();

    if (!safeTitle || !safeBody) {
      toast.error("العنوان والنص مطلوبان");
      return;
    }

    if (mode === "test_device" && !testDeviceId.trim()) {
      toast.error("أدخل رقم الجهاز للاختبار");
      return;
    }

    setLoading(true);
    setSent(false);
    try {
      const payload = buildPayload({
        title: safeTitle,
        body: safeBody,
        url,
        selectedShifts,
        mode,
        testDeviceId,
      });

      const { data, error } = await supabase.functions.invoke("send-push-notification", {
        body: payload,
      });

      if (error) {
        console.error("External notification send error:", error);
        toast.error("فشل إرسال الإشعار");
        return;
      }

      setSent(true);
      toast.success("تم إرسال الإشعار بنجاح! ✅");
      console.log("External notification send result:", data);
    } catch (e) {
      console.error(e);
      toast.error("حدث خطأ غير متوقع");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-background text-foreground" dir="rtl">
      {/* Header with gradient - like GatheringAlertModal */}
      <div className="bg-gradient-to-br from-primary via-primary/90 to-green-500 text-primary-foreground p-8 text-center relative overflow-hidden">
        {/* Animated background circles */}
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute -top-4 -right-4 w-24 h-24 bg-white/10 rounded-full animate-pulse" />
          <div className="absolute -bottom-8 -left-8 w-32 h-32 bg-white/5 rounded-full animate-pulse delay-500" />
          <div className="absolute top-1/2 left-1/4 w-16 h-16 bg-white/5 rounded-full animate-pulse delay-300" />
        </div>
        
        <div className="relative z-10">
          <div className="text-5xl mb-3">📢</div>
          <h1 className="text-2xl font-bold mb-2">الإشعار الخارجي</h1>
          <p className="text-primary-foreground/80 text-sm">
            لوحة مستقلة لإرسال إشعارات فورية للمشتركين
          </p>
        </div>
      </div>

      {/* Content Card */}
      <section className="mx-auto w-full max-w-lg px-4 -mt-4 pb-16">
        <div className="bg-card rounded-2xl shadow-xl border p-6 space-y-6">
          
          {/* Title Input */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-foreground">
              <Type className="w-4 h-4 text-primary" />
              <Label htmlFor="ext-title" className="font-bold">العنوان</Label>
            </div>
            <Input
              id="ext-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="text-lg"
              dir="rtl"
            />
          </div>

          {/* Body Input */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-foreground">
              <MessageSquare className="w-4 h-4 text-primary" />
              <Label htmlFor="ext-body" className="font-bold">نص الإشعار</Label>
            </div>
            <Textarea
              id="ext-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              className="text-base"
              dir="rtl"
            />
          </div>

          {/* URL Input */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-foreground">
              <LinkIcon className="w-4 h-4 text-primary" />
              <Label htmlFor="ext-url" className="font-bold">الرابط عند الضغط</Label>
            </div>
            <Input
              id="ext-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="/football"
              dir="ltr"
              className="text-sm"
            />
            <p className="text-xs text-muted-foreground">مثال: /football أو /</p>
          </div>

          <Separator />

          {/* Send Mode Selection - styled like action buttons */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-foreground">
              <Bell className="w-4 h-4 text-primary" />
              <span className="font-bold">وضع الإرسال</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant={mode === "broadcast" ? "default" : "outline"}
                className={`h-14 text-base font-bold ${
                  mode === "broadcast" 
                    ? "bg-gradient-to-r from-primary to-green-500 hover:from-primary/90 hover:to-green-500/90" 
                    : ""
                }`}
                onClick={() => setMode("broadcast")}
              >
                <Users className="w-5 h-5 ml-2" />
                عام/ورديات
              </Button>
              <Button
                type="button"
                variant={mode === "test_device" ? "default" : "outline"}
                className={`h-14 text-base font-bold ${
                  mode === "test_device" 
                    ? "bg-gradient-to-r from-primary to-green-500 hover:from-primary/90 hover:to-green-500/90" 
                    : ""
                }`}
                onClick={() => setMode("test_device")}
              >
                <Smartphone className="w-5 h-5 ml-2" />
                جهاز واحد
              </Button>
            </div>
          </div>

          {/* Conditional Content based on mode */}
          {mode === "broadcast" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-primary" />
                  <span className="font-bold">تحديد الورديات</span>
                </div>
                <span className="text-muted-foreground text-xs">
                  {selectedShifts.length === 0 ? "الكل" : `${selectedShifts.length} وردية`}
                </span>
              </div>
              
              {/* Progress bar like player count */}
              <Progress 
                value={selectedShifts.length === 0 ? 100 : (selectedShifts.length / 4) * 100} 
                className="h-2" 
              />
              
              <div className="grid grid-cols-4 gap-2">
                {SHIFT_GROUPS.map((g) => (
                  <label 
                    key={g} 
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border-2 cursor-pointer transition-all ${
                      selected[g] 
                        ? "border-primary bg-primary/10 text-primary" 
                        : "border-muted bg-muted/30 hover:border-primary/50"
                    }`}
                  >
                    <Checkbox
                      checked={selected[g]}
                      onCheckedChange={(v) =>
                        setSelected((prev) => ({ ...prev, [g]: Boolean(v) }))
                      }
                      className="sr-only"
                    />
                    <span className="text-2xl font-bold">{g}</span>
                    <span className="text-xs text-muted-foreground">وردية</span>
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground text-center">
                إذا لم تحدد شيئاً سيتم الإرسال لجميع المشتركين
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-foreground">
                <Smartphone className="w-4 h-4 text-primary" />
                <Label htmlFor="ext-device" className="font-bold">رقم الجهاز (Device ID)</Label>
              </div>
              <Input
                id="ext-device"
                value={testDeviceId}
                onChange={(e) => setTestDeviceId(e.target.value)}
                placeholder="device_xxx"
                dir="ltr"
                className="font-mono text-sm"
              />
            </div>
          )}

          <Separator />

          {/* Send Button - styled like Join button */}
          <div className="space-y-3">
            {sent ? (
              <Button
                variant="outline"
                className="w-full h-16 border-green-500 text-green-600 bg-green-50 dark:bg-green-950/30 cursor-default text-lg font-bold"
                disabled
              >
                <CheckCircle className="w-6 h-6 ml-2" />
                تم الإرسال بنجاح! ✅
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleSend}
                disabled={loading}
                className="w-full h-16 text-lg font-bold bg-gradient-to-r from-primary to-green-500 hover:from-primary/90 hover:to-green-500/90"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-6 h-6 ml-2 animate-spin" />
                    جارٍ الإرسال...
                  </>
                ) : (
                  <>
                    <Send className="w-6 h-6 ml-2" />
                    إرسال الإشعار
                  </>
                )}
              </Button>
            )}
            
            {sent && (
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => setSent(false)}
              >
                إرسال إشعار آخر
              </Button>
            )}
          </div>
        </div>

        {/* Footer note */}
        <p className="mt-6 text-xs text-muted-foreground text-center px-4">
          💡 للحصول على الإشعارات في الخلفية، تأكد من تثبيت التطبيق كـ PWA على جهازك
        </p>
      </section>
    </main>
  );
}
