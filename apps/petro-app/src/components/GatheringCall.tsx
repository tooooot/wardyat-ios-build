import { L } from '@/i18n/L';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Megaphone, MapPinCheck, Footprints, XCircle, BellRing } from 'lucide-react';

type ArrivalStatus = 'coming' | 'arrived' | 'cant';

interface CallRow {
  id: string;
  gathering_id: string;
  captain_device_id: string;
  captain_name: string | null;
  message: string | null;
  kind: 'call' | 'reminder';
  created_at: string;
}

interface ArrivalRow {
  id: string;
  gathering_id: string;
  device_id: string;
  player_name: string | null;
  status: ArrivalStatus;
  eta_minutes: number | null;
  updated_at: string;
}

export interface CallTarget {
  device_id: string;
  player_name: string | null;
}

interface Props {
  gatheringId: string;
  gatheringTime: string;
  fieldName: string;
  deviceId: string;
  playerName: string;
  /** اللاعبون المسجّلون + مشتركو الملعب (لمن يُرسل لهم النداء) */
  targets: CallTarget[];
  /** يطلب اسم اللاعب إن لم يكن موجوداً ثم ينفّذ الإجراء */
  requireName: (action: () => void) => void;
  /** الكابتن فقط ينادي (الدور يُمنح من الأدمن) */
  canCall: boolean;
}

const ETA_CHOICES = [5, 10, 15, 30];

export function GatheringCall({ gatheringId, gatheringTime, fieldName, deviceId, playerName, targets, requireName, canCall }: Props) {
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [arrivals, setArrivals] = useState<ArrivalRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    const [c, a] = await Promise.all([
      supabase.from('football_calls').select('*').eq('gathering_id', gatheringId).order('created_at', { ascending: true }),
      supabase.from('football_arrivals').select('*').eq('gathering_id', gatheringId),
    ]);
    if (c.data) setCalls(c.data as CallRow[]);
    if (a.data) setArrivals(a.data as ArrivalRow[]);
  }, [gatheringId]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`football-call-${gatheringId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'football_calls', filter: `gathering_id=eq.${gatheringId}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'football_arrivals', filter: `gathering_id=eq.${gatheringId}` }, load)
      .subscribe();
    const tick = setInterval(() => setNow(Date.now()), 15000);
    // احتياط إن انقطع الـ realtime
    const poll = setInterval(load, 10000);
    return () => {
      supabase.removeChannel(channel);
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [gatheringId, load]);

  const firstCall = calls[0] ?? null;
  const lastCall = calls[calls.length - 1] ?? null;
  const isCaptain = firstCall?.captain_device_id === deviceId;
  const myArrival = arrivals.find(a => a.device_id === deviceId) ?? null;
  const isLate = now > new Date(gatheringTime).getTime();

  async function respond(status: ArrivalStatus, eta?: number) {
    const name = (localStorage.getItem('football_player_name') || playerName || '').trim();
    const { error } = await supabase.from('football_arrivals').upsert(
      {
        gathering_id: gatheringId,
        device_id: deviceId,
        player_name: name || null,
        status,
        eta_minutes: status === 'coming' ? eta ?? null : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'gathering_id,device_id' },
    );
    if (error) {
      toast.error(L("تعذّر تسجيل ردّك، حاول مرة ثانية"));
      return;
    }
    toast.success(status === 'arrived' ? L("📍 وصلتَ! عرف الكابتن بوصولك") : status === 'coming' ? L("🏃 عرف الكابتن أنك في الطريق") : L("تم، لعلها في المرة القادمة"));
    load();
  }

  // ردّ سريع قادم من أزرار الإشعار (?respond=coming|cant أو رسالة من الـ service worker)
  useEffect(() => {
    if (!firstCall || isCaptain) return;
    let r: string | null = null;
    try {
      r = sessionStorage.getItem('football_pending_respond');
      sessionStorage.removeItem('football_pending_respond');
    } catch { /* ignore */ }
    if (r === 'coming' || r === 'cant') {
      requireName(() => respond(r as ArrivalStatus, undefined));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstCall?.id]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'football-respond' && (e.data.action === 'coming' || e.data.action === 'cant')) {
        requireName(() => respond(e.data.action, undefined));
      }
    };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** النداء يصل «المتاحين الآن» فقط حسب جدول ورديتهم الفعلي ونوع الملعب (يحسبه الخادم) */
  async function sendPush(call: CallRow, onlyUnresponded: boolean, title: string, body: string) {
    const { data, error } = await supabase.functions.invoke('football-dispatch', {
      body: { mode: 'call', gathering_id: gatheringId, call_id: call.id, title, body, only_unresponded: onlyUnresponded },
    });
    if (error) return { sent: 0, total: 0, noPush: 0 };
    const d = data as { sent?: number; total?: number; noPush?: number };
    return { sent: d.sent ?? 0, total: d.total ?? 0, noPush: d.noPush ?? 0 };
  }

  const [freeNow, setFreeNow] = useState<{ available: number; withPush: number } | null>(null);
  useEffect(() => {
    if (!canCall) return;
    supabase.functions.invoke('football-dispatch', { body: { mode: 'preview', gathering_id: gatheringId } })
      .then(({ data, error }) => { if (!error && data) setFreeNow(data as { available: number; withPush: number }); });
  }, [canCall, gatheringId, calls.length]);

  async function startCall(kind: 'call' | 'reminder') {
    if (busy) return;
    setBusy(true);
    try {
      const name = (localStorage.getItem('football_player_name') || playerName || '').trim() || 'الكابتن';
      const message = kind === 'call' ? `هيا إلى التجمّع! ${fieldName} الآن` : `لم يصلنا ردّك! الكابتن ينتظرك في ${fieldName}`;
      const { data: call, error } = await supabase
        .from('football_calls')
        .insert({ gathering_id: gatheringId, captain_device_id: deviceId, captain_name: name, message, kind })
        .select()
        .single();
      if (error || !call) {
        toast.error(L("تعذّر إرسال النداء"));
        return;
      }
      const title = kind === 'call' ? `⚽ ${name} ينادي: تجمّع الكورة!` : `⏰ تذكير من ${name}`;
      const res = await sendPush(call as CallRow, kind === 'reminder', title, message);
      toast.success(
        res.total === 0
          ? L("تم النداء — لا متاحين الآن حسب جداول الورديات")
          : L("📣 وصل النداء لـ {0} من {1} متاح الآن{2}", res.sent, res.total, res.noPush > 0 ? L(" ({0} إشعاراتهم غير مفعّلة)", res.noPush) : ''),
      );
      load();
    } finally {
      setBusy(false);
    }
  }

  const board = useMemo(() => {
    const byDevice = new Map(arrivals.map(a => [a.device_id, a]));
    const known = new Map<string, { device_id: string; name: string; arrival: ArrivalRow | null }>();
    targets.forEach(t => {
      if (t.device_id === firstCall?.captain_device_id) return;
      known.set(t.device_id, { device_id: t.device_id, name: t.player_name || L("لاعب"), arrival: byDevice.get(t.device_id) ?? null });
    });
    arrivals.forEach(a => {
      if (a.device_id === firstCall?.captain_device_id || known.has(a.device_id)) return;
      known.set(a.device_id, { device_id: a.device_id, name: a.player_name || L("لاعب"), arrival: a });
    });
    return Array.from(known.values());
  }, [arrivals, targets, firstCall]);

  // ===== لا يوجد نداء بعد =====
  if (!firstCall) {
    if (!canCall) return <p className="text-sm text-muted-foreground text-center">{L("بانتظار نداء الكابتن…")}</p>;
    return (
      <Button
        data-testid="start-call"
        className="w-full h-12 font-bold bg-gradient-to-r from-orange-500 to-red-500 text-white"
        disabled={busy}
        onClick={() => requireName(() => startCall('call'))}
      >
        <Megaphone className="w-5 h-5 me-2" />
        {L("أنا الكابتن — ناد التجمّع")}{freeNow ? L(" (متاح الآن {0})", freeNow.available) : ''}
      </Button>
    );
  }

  const counts = {
    arrived: board.filter(b => b.arrival?.status === 'arrived').length,
    coming: board.filter(b => b.arrival?.status === 'coming').length,
    cant: board.filter(b => b.arrival?.status === 'cant').length,
    silent: board.filter(b => !b.arrival).length,
  };

  // ===== لوحة الكابتن =====
  if (isCaptain) {
    return (
      <div data-testid="captain-board" className="rounded-xl border-2 border-orange-400/60 bg-orange-50 dark:bg-orange-950/20 p-3 space-y-3">
        <div className="flex items-center justify-between">
          <div className="font-bold flex items-center gap-2"><Megaphone className="w-5 h-5 text-orange-500" />{' '}{L("لوحة الكابتن")}</div>
          <div className="flex gap-1 text-xs">
            {freeNow && <Badge variant="outline">{L("متاح الآن")}{' '}{freeNow.available}</Badge>}
            <Badge className="bg-green-600">{L("وصل")}{' '}{counts.arrived}</Badge>
            <Badge className="bg-blue-600">{L("في الطريق")}{' '}{counts.coming}</Badge>
            <Badge variant="secondary">{L("لم يردّ")}{' '}{counts.silent}</Badge>
          </div>
        </div>
        <ul className="space-y-1">
          {board.length === 0 && <li className="text-sm text-muted-foreground">{L("لا يوجد لاعبون مسجّلون بعد")}</li>}
          {board.map(b => {
            const st = b.arrival?.status;
            const late = isLate && st !== 'arrived' && st !== 'cant';
            return (
              <li key={b.device_id} data-testid="board-row" data-status={st ?? 'silent'} className="flex items-center justify-between text-sm bg-background/70 rounded-lg px-3 py-2">
                <span className="font-medium">{b.name}</span>
                <span className="flex items-center gap-2">
                  {late && <Badge variant="destructive">{L("متأخر")}</Badge>}
                  {st === 'arrived' && <span className="text-green-600">{L("📍 وصل")}</span>}
                  {st === 'coming' && <span className="text-blue-600">{L("🏃 في الطريق")}{b.arrival?.eta_minutes ? L(" ({0} د)", b.arrival.eta_minutes) : ''}</span>}
                  {st === 'cant' && <span className="text-muted-foreground">{L("😅 لا يستطيع")}</span>}
                  {!st && <span className="text-muted-foreground">{L("⏳ لم يردّ")}</span>}
                </span>
              </li>
            );
          })}
        </ul>
        <Button
          data-testid="send-reminder"
          variant="outline"
          className="w-full"
          disabled={busy || counts.silent === 0}
          onClick={() => startCall('reminder')}
        >
          <BellRing className="w-4 h-4 me-2" />
          {L("ذكّر من لم يردّ (")}{counts.silent})
        </Button>
      </div>
    );
  }

  // ===== لاعب وصله نداء =====
  return (
    <div data-testid="player-call" className="rounded-xl border-2 border-orange-400/60 bg-orange-50 dark:bg-orange-950/20 p-3 space-y-3">
      <div className="flex items-center gap-2 font-bold">
        <Megaphone className="w-5 h-5 text-orange-500 animate-pulse" />
        {firstCall.captain_name || L("الكابتن")}{' '}{L("ينادي!")}
      </div>
      <p className="text-sm">{lastCall?.message}</p>
      {myArrival?.status === 'arrived' ? (
        <div className="text-green-600 font-bold text-center py-2">{L("📍 سجّلنا وصولك")}</div>
      ) : myArrival?.status === 'cant' ? (
        <div className="text-center text-muted-foreground py-2">{L("😅 أبلغتَ الكابتن أنك لا تستطيع")}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Button data-testid="btn-arrived" className="h-12 bg-green-600 hover:bg-green-700" onClick={() => requireName(() => respond('arrived'))}>
              <MapPinCheck className="w-5 h-5 me-1" />{' '}{L("وصلت")}
            </Button>
            <Button data-testid="btn-cant" variant="outline" className="h-12" onClick={() => requireName(() => respond('cant'))}>
              <XCircle className="w-5 h-5 me-1" />{' '}{L("لا أستطيع")}
            </Button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm flex items-center gap-1"><Footprints className="w-4 h-4" />{' '}{L("أنا في الطريق، سأصل خلال:")}</span>
            {ETA_CHOICES.map(m => (
              <Button
                key={m}
                data-testid={`eta-${m}`}
                size="sm"
                variant={myArrival?.status === 'coming' && myArrival.eta_minutes === m ? 'default' : 'outline'}
                onClick={() => requireName(() => respond('coming', m))}
              >
                {m}{' '}{L("د")}
              </Button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
