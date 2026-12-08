import { L, DIR, dfLocale } from '@/i18n/L';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { MapPin, Users, Clock, Bell, BellOff, Trash2, Info, Settings, Zap, CheckCircle, XCircle, User, ChevronDown, ChevronUp, Smartphone } from 'lucide-react';
import { format, differenceInSeconds } from 'date-fns';
import { useShiftConfig } from '@/hooks/useShiftConfig';
import { Link } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { GatheringAlertModal } from './GatheringAlertModal';
import { GatheringCall } from './GatheringCall';
import { FootballReaction, type Reaction } from './FootballReaction';
import { FootballAdminPanel } from './FootballAdminPanel';
import { FullScreenAllow } from './FullScreenAllow';
import type { FootballCallEvent } from '@/utils/footballCalls';
import { useAuth, type ShiftGroupId } from '@/contexts/AuthContext';
import { useFootballPush } from '@/hooks/useFootballPush';
import { isNativeApp } from '@/utils/capacitorPush';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

interface Field {
  id: string;
  name: string;
  location: string | null;
}

interface Subscription {
  id: string;
  device_id: string;
  field_id: string;
  player_name: string;
  shift_group: string;
  is_active: boolean;
}

interface FieldSetting {
  id: string;
  field_id: string;
  play_time: string;
  reminder_minutes: number;
  is_active: boolean;
}

interface Gathering {
  id: string;
  field_id: string;
  shift_type: string;
  gathering_time: string;
  created_by: string;
  status: string;
  expires_at: string | null;
  max_players: number;
  is_full: boolean;
  shift_group?: string | null;
}

interface Registration {
  id: string;
  field_id: string;
  device_id: string;
  player_name: string;
  shift_type: string;
}

// Get device ID from localStorage or generate new one
function getDeviceId(): string {
  let deviceId = localStorage.getItem('football_device_id');
  if (!deviceId) {
    deviceId = 'device_' + Math.random().toString(36).substring(2, 15);
    localStorage.setItem('football_device_id', deviceId);
  }
  return deviceId;
}

// Format time for display
function formatTime(timeStr: string): string {
  try {
    const [hours, minutes] = timeStr.split(':');
    const hour = parseInt(hours);
    const period = hour >= 12 ? L("م") : L("ص");
    const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
    return `${displayHour}:${minutes} ${period}`;
  } catch {
    return timeStr;
  }
}

// Generate a stable key for a gathering based on field + date/time
function getGatheringKey(gathering: Gathering): string {
  const playTime = new Date(gathering.gathering_time);
  const dateStr = playTime.toISOString().split('T')[0]; // YYYY-MM-DD
  const timeStr = playTime.toTimeString().slice(0, 5); // HH:MM
  return `${gathering.field_id}|${dateStr}|${timeStr}`;
}

// Check if gathering is within the 2-hour announcement window
function isWithinAnnouncementWindow(gathering: Gathering): boolean {
  const playTime = new Date(gathering.gathering_time);
  const now = new Date();
  const twoHoursBefore = new Date(playTime.getTime() - 2 * 60 * 60 * 1000);
  return now >= twoHoursBefore && now < playTime;
}

// Check if gathering has expired (play time passed)
function isGatheringExpired(gathering: Gathering): boolean {
  const playTime = new Date(gathering.gathering_time);
  return new Date() >= playTime;
}

export function FootballPage({ incomingCall = null, onCallHandled }: { incomingCall?: FootballCallEvent | null; onCallHandled?: () => void } = {}) {
  const { isCaptainOf, isAdmin, roles } = useAuth();
  const [adminOpenSignal, setAdminOpenSignal] = useState(0);
  const push = useFootballPush();
  const [fields, setFields] = useState<Field[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [fieldSettings, setFieldSettings] = useState<FieldSetting[]>([]);
  const [gatherings, setGatherings] = useState<Gathering[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('football_player_name') || '');
  const [showNameDialog, setShowNameDialog] = useState(false);
  const [pendingCallAction, setPendingCallAction] = useState<(() => void) | null>(null);
  const [liveGatherings, setLiveGatherings] = useState<Gathering[]>([]);
  const [pendingAction, setPendingAction] = useState<{ type: 'subscribe' | 'join'; data: any } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [countdown, setCountdown] = useState<Record<string, string>>({});
  
  // Alert modal state - use key-based tracking
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [alertGathering, setAlertGathering] = useState<Gathering | null>(null);
  const seenGatheringKeys = useRef<Set<string>>(new Set());
  
  // User responses to gatherings (stored by activeKey, not by id)
  // Format: { "field_id|date|time": "joined" | "busy" | "dismissed" }
  const [userResponses, setUserResponses] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('football_user_responses');
      return saved ? JSON.parse(saved) : {};
    } catch { return {}; }
  });

  // للمسجَّل: معرّف الجهاز = معرّف حسابه، ليطابقه محرك «من متاح الآن» على الخادم
  const { user: authUser } = useAuth();
  const deviceId = authUser?.id ?? getDeviceId();
  const { selectedGroup } = useShiftConfig();
  
  const [reaction, setReaction] = useState<Reaction | null>(null);
  // true من لحظة الضغط حتى يصل الرد: يعرض فيديو الترقّب (kind=null) ثم النتيجة
  const [reactionPending, setReactionPending] = useState(false);

  // Save user response and collapse the card
  const saveUserResponse = useCallback((gathering: Gathering, response: 'joined' | 'busy' | 'dismissed') => {
    if (response === 'joined') { setReaction('goal'); setReactionPending(true); }
    else if (response === 'busy') { setReaction('miss'); setReactionPending(true); }
    const key = getGatheringKey(gathering);
    console.log('[FootballPage] saveUserResponse called:', { key, response, gatheringId: gathering.id });
    setUserResponses(prev => {
      const next = { ...prev, [key]: response };
      console.log('[FootballPage] userResponses updated:', next);
      localStorage.setItem('football_user_responses', JSON.stringify(next));
      return next;
    });
  }, []);
  
  // Close the alert modal immediately and forcefully
  const closeAlertModal = useCallback(() => {
    console.log('[FootballPage] closeAlertModal called');
    setShowAlertModal(false);
    // Small delay before clearing gathering to prevent flash
    setTimeout(() => setAlertGathering(null), 100);
  }, []);

  // Check if user has responded to a gathering
  const hasUserResponded = useCallback((gathering: Gathering): boolean => {
    const key = getGatheringKey(gathering);
    return key in userResponses;
  }, [userResponses]);

  // Get user's response for a gathering
  const getUserResponse = useCallback((gathering: Gathering): string | null => {
    const key = getGatheringKey(gathering);
    return userResponses[key] || null;
  }, [userResponses]);

  // Load data
  useEffect(() => {
    loadData();
    
    // Subscribe to realtime updates
    const subscriptionsChannel = supabase
      .channel('football-subscriptions-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'football_subscriptions' }, () => {
        loadSubscriptions();
      })
      .subscribe();

    const gatheringsChannel = supabase
      .channel('football-gatherings-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'football_gatherings' }, (payload) => {
        // Handle new gathering - show alert if it matches user's shift
        handleNewGathering(payload.new as Gathering);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'football_gatherings' }, () => {
        loadGatherings();
      })
      .subscribe();

    const fieldsChannel = supabase
      .channel('football-fields-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'football_fields' }, () => {
        loadFields();
      })
      .subscribe();

    const registrationsChannel = supabase
      .channel('football-registrations-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'football_registrations' }, () => {
        loadRegistrations();
        // Check if gathering is now full
        checkGatheringFull();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(subscriptionsChannel);
      supabase.removeChannel(gatheringsChannel);
      supabase.removeChannel(fieldsChannel);
      supabase.removeChannel(registrationsChannel);
    };
  }, [selectedGroup]);

  // Handle new gathering notification
  const handleNewGathering = (gathering: Gathering) => {
    const gatheringKey = getGatheringKey(gathering);
    
    // Don't show if already seen this key
    if (seenGatheringKeys.current.has(gatheringKey)) return;
    
    // Don't show if user already responded
    if (userResponses[gatheringKey]) return;
    
    // Check if this gathering matches user's shift
    const targetShifts = gathering.shift_type?.split(',').map(s => s.trim()) || [];
    const isMatchingShift = targetShifts.includes(selectedGroup) || targetShifts.includes('OFF');
    
    // Check if gathering is within the 2-hour window and not expired
    const isWithinWindow = isWithinAnnouncementWindow(gathering);
    const isExpired = isGatheringExpired(gathering);
    
    if (!forMyShift(gathering)) return;

    if (isMatchingShift && gathering.status === 'active' && !gathering.is_full && isWithinWindow && !isExpired) {
      seenGatheringKeys.current.add(gatheringKey);
      setAlertGathering(gathering);
      setShowAlertModal(true);
      
      // Play notification sound (if supported)
      try {
        const audio = new Audio('/notification.mp3');
        audio.volume = 0.5;
        audio.play().catch(() => {}); // Ignore if audio can't play
      } catch {}
      
      // Get play time formatted
      const playTime = new Date(gathering.gathering_time);
      const hour = playTime.getHours();
      const minutes = playTime.getMinutes().toString().padStart(2, '0');
      const period = hour >= 12 ? L("م") : L("ص");
      const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
      const timeFormatted = `${displayHour}:${minutes} ${period}`;
      
      // Count current registrations for this gathering
      const fieldRegs = registrations.filter(r => 
        r.field_id === gathering.field_id && 
        gathering.shift_type.split(',').map(s => s.trim()).includes(r.shift_type)
      );
      const playerCount = fieldRegs.length;
      const maxPlayers = gathering.max_players || 20;
      
      // Show enhanced toast with more info
      toast.success(L("⚽ تجمع كورة جديد!"), {
        description: L("📍 {0} - ⏰ {1} - 👥 {2}/{3} لاعب", getFieldName(gathering.field_id), timeFormatted, playerCount, maxPlayers),
        duration: 5000,
      });
    }
  };

  // Check if a gathering is now full
  const checkGatheringFull = async () => {
    if (!alertGathering) return;
    
    const fieldRegs = registrations.filter(r => r.field_id === alertGathering.field_id);
    const maxPlayers = alertGathering.max_players || 20;
    
    if (fieldRegs.length >= maxPlayers) {
      // Update gathering as full
      await supabase
        .from('football_gatherings')
        .update({ is_full: true })
        .eq('id', alertGathering.id);
    }
  };

  // Countdown timer
  useEffect(() => {
    const interval = setInterval(() => {
      const newCountdown: Record<string, string> = {};
      gatherings.forEach(g => {
        const gatheringTime = new Date(g.gathering_time);
        const now = new Date();
        const totalSeconds = differenceInSeconds(gatheringTime, now);
        
        if (totalSeconds > 0) {
          const hours = Math.floor(totalSeconds / 3600);
          const minutes = Math.floor((totalSeconds % 3600) / 60);
          const seconds = totalSeconds % 60;
          
          if (hours > 0) {
            newCountdown[g.id] = `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
          } else {
            newCountdown[g.id] = `${minutes}:${seconds.toString().padStart(2, '0')}`;
          }
        } else {
          newCountdown[g.id] = L("بدأ!");
        }
      });
      setCountdown(newCountdown);
    }, 1000);

    return () => clearInterval(interval);
  }, [gatherings]);

  async function loadData() {
    setIsLoading(true);
    await Promise.all([loadFields(), loadSubscriptions(), loadFieldSettings(), loadGatherings(), loadRegistrations()]);
    setIsLoading(false);
  }

  async function loadFields() {
    const { data } = await supabase.from('football_fields').select('*');
    if (data) {
      setFields(data);
    }
  }

  async function loadSubscriptions() {
    const { data } = await supabase.from('football_subscriptions').select('*');
    if (data) setSubscriptions(data as Subscription[]);
  }

  async function loadFieldSettings() {
    const { data } = await supabase.from('football_settings').select('*');
    if (data) setFieldSettings(data as FieldSetting[]);
  }

  // تجمّع موجَّه لوردية أخرى لا يظهر (NULL = لكل الورديات)
  const forMyShift = (g: { shift_group?: string | null }) => !g.shift_group || g.shift_group === selectedGroup;

  async function loadGatherings() {
    // Only get gatherings whose play time is in the future (not started yet)
    const now = new Date();
    const { data } = await supabase
      .from('football_gatherings')
      .select('*')
      .eq('status', 'active')
      .gte('gathering_time', now.toISOString()) // Only future gatherings
      .order('gathering_time', { ascending: true });
    if (data) setGatherings((data as Gathering[]).filter(forMyShift));

    // تجمّعات قريبة (قبل ساعتين) أو بدأت قبل أقل من 3 ساعات — لنداء الكابتن ولوحة الحضور
    const { data: live } = await supabase
      .from('football_gatherings')
      .select('*')
      .eq('status', 'active')
      .gte('gathering_time', new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString())
      .lte('gathering_time', new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString())
      .order('gathering_time', { ascending: true });
    if (live) setLiveGatherings((live as Gathering[]).filter(forMyShift));
  }

  async function loadRegistrations() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const { data } = await supabase
      .from('football_registrations')
      .select('*')
      .gte('created_at', today.toISOString());
    if (data) setRegistrations(data as Registration[]);
  }

  // Check if user is subscribed to a field
  function isSubscribed(fieldId: string): boolean {
    return subscriptions.some(
      s => s.device_id === deviceId && s.field_id === fieldId && s.is_active
    );
  }

  // Check if user is registered for a gathering
  function isRegisteredForGathering(gatheringId: string, fieldId: string): boolean {
    return registrations.some(
      r => r.device_id === deviceId && r.field_id === fieldId
    );
  }

  // Get registrations count for a gathering
  function getGatheringRegistrationsCount(fieldId: string): number {
    return registrations.filter(r => r.field_id === fieldId).length;
  }

  // Get registrations for a gathering
  function getGatheringRegistrations(fieldId: string): Registration[] {
    return registrations.filter(r => r.field_id === fieldId);
  }

  // Get my subscriptions
  function getMySubscriptions(): Subscription[] {
    return subscriptions.filter(s => s.device_id === deviceId && s.is_active);
  }

  // Get field setting
  function getFieldSetting(fieldId: string): FieldSetting | undefined {
    return fieldSettings.find(s => s.field_id === fieldId);
  }

  // Get subscriptions count for a field
  function getFieldSubscribersCount(fieldId: string): number {
    return subscriptions.filter(s => s.field_id === fieldId && s.is_active).length;
  }

  // Save name to localStorage
  function savePlayerName(name: string) {
    localStorage.setItem('football_player_name', name);
    setPlayerName(name);
  }

  // Check if name is saved, if not show dialog
  function requireName(actionType: 'subscribe' | 'join', data: any): boolean {
    const savedName = localStorage.getItem('football_player_name');
    if (savedName && savedName.trim()) {
      setPlayerName(savedName);
      return true;
    }
    setPendingAction({ type: actionType, data });
    setShowNameDialog(true);
    return false;
  }

  // Handle name submission from dialog
  async function handleNameSubmit() {
    if (!playerName.trim()) {
      toast.error(L("الرجاء إدخال اسمك"));
      return;
    }
    
    savePlayerName(playerName.trim());
    setShowNameDialog(false);
    
    // Execute pending action
    if (pendingAction) {
      if (pendingAction.type === 'subscribe') {
        await executeSubscribe(pendingAction.data);
      } else if (pendingAction.type === 'join') {
        await executeJoinGathering(pendingAction.data);
      }
      setPendingAction(null);
    }
    if (pendingCallAction) {
      const run = pendingCallAction;
      setPendingCallAction(null);
      run();
    }
  }

  // Subscribe to a field
  async function handleSubscribe(fieldId: string) {
    if (!requireName('subscribe', fieldId)) return;
    await executeSubscribe(fieldId);
  }

  async function executeSubscribe(fieldId: string) {
    const name = localStorage.getItem('football_player_name') || playerName;
    
    const { error } = await supabase.from('football_subscriptions').upsert({
      device_id: deviceId,
      field_id: fieldId,
      player_name: name.trim(),
      shift_group: selectedGroup,
      is_active: true,
    }, { onConflict: 'device_id,field_id' });

    if (error) {
      console.error('Subscribe error:', error);
      toast.error(L("حدث خطأ في التسجيل"));
    } else {
      toast.success(L("تم تسجيلك! سيصلك تنبيه عند وجود تجمع مناسب لورديتك"));
    }
  }

  // Unsubscribe from a field
  async function handleUnsubscribe(fieldId: string) {
    const { error } = await supabase
      .from('football_subscriptions')
      .delete()
      .eq('device_id', deviceId)
      .eq('field_id', fieldId);

    if (!error) {
      toast.success(L("تم إلغاء التسجيل"));
    }
  }

  // Register for a gathering (I'm coming!)
  async function handleJoinGathering(gathering: Gathering) {
    if (!requireName('join', gathering)) return;
    await executeJoinGathering(gathering);
  }

  async function executeJoinGathering(gathering: Gathering) {
    const name = localStorage.getItem('football_player_name') || playerName;
    setReactionPending(true);

    const { error } = await supabase.from('football_registrations').insert({
      device_id: deviceId,
      field_id: gathering.field_id,
      player_name: name.trim(),
      shift_type: gathering.shift_type,
    });

    if (error) {
      setReactionPending(false);
      if (error.code === '23505') {
        toast.error(L("أنت مسجل مسبقاً!"));
      } else {
        console.error('Join error:', error);
        toast.error(L("حدث خطأ في التسجيل"));
      }
    } else {
      toast.success(L("🔥 أحسنت! تم تسجيلك في التجمع"));
      saveUserResponse(gathering, 'joined');
    }
  }

  // Cancel registration
  async function handleCancelRegistration(fieldId: string) {
    const { error } = await supabase
      .from('football_registrations')
      .delete()
      .eq('device_id', deviceId)
      .eq('field_id', fieldId);

    if (!error) {
      toast.success(L("تم إلغاء تسجيلك"));
    }
  }

  // Get field name by ID
  function getFieldName(fieldId: string): string {
    return fields.find(f => f.id === fieldId)?.name || L("ملعب");
  }

  // من يُرسل لهم نداء التجمّع: المسجّلون في هذا التجمّع + مشتركو الملعب
  function getCallTargets(g: Gathering) {
    const shifts = g.shift_type.split(',').map(x => x.trim());
    const map = new Map<string, { device_id: string; player_name: string | null }>();
    subscriptions
      .filter(sub => sub.field_id === g.field_id && sub.is_active)
      .forEach(sub => map.set(sub.device_id, { device_id: sub.device_id, player_name: sub.player_name }));
    registrations
      .filter(r => r.field_id === g.field_id && shifts.includes(r.shift_type))
      .forEach(r => map.set(r.device_id, { device_id: r.device_id, player_name: r.player_name }));
    return Array.from(map.values());
  }

  // يطلب الاسم (إن لم يكن محفوظاً) ثم ينفّذ الإجراء
  function runWithName(action: () => void) {
    if ((localStorage.getItem('football_player_name') || playerName).trim()) {
      action();
      return;
    }
    setPendingCallAction(() => action);
    setShowNameDialog(true);
  }

  // Get active gathering for today (within 2-hour window and not expired)
  const activeGathering = useMemo(() => {
    const now = new Date();
    // Filter gatherings that are within announcement window and not expired
    const validGatherings = gatherings.filter(g => {
      if (isGatheringExpired(g)) return false;
      if (!isWithinAnnouncementWindow(g)) return false;
      return true;
    });
    return validGatherings.length > 0 ? validGatherings[0] : null;
  }, [gatherings]);
  
  // Check if user has responded to active gathering
  const activeGatheringResponse = activeGathering ? getUserResponse(activeGathering) : null;
  const isActiveGatheringMinimized = activeGatheringResponse !== null;
  
  console.log('[FootballPage] Render state:', { 
    activeGatheringId: activeGathering?.id, 
    activeGatheringResponse, 
    isActiveGatheringMinimized,
    userResponses
  });

  // State for manually expanding minimized card
  const [expandedCards, setExpandedCards] = useState<Set<string>>(new Set());
  
  const toggleCardExpansion = (gathering: Gathering) => {
    const key = getGatheringKey(gathering);
    setExpandedCards(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const isCardExpanded = (gathering: Gathering) => {
    return expandedCards.has(getGatheringKey(gathering));
  };

  // وصل نداء (إشعار/شاشة نداء): نفتح نافذة الرد على ذلك التجمّع، أو ننفّذ زرّ «جاي/مشغول» الذي ضغطه المستخدم
  useEffect(() => {
    if (!incomingCall || isLoading) return;
    // تنبيه للكابتن (فرصة تجمّع/اكتمال/قلّة): نفتح لوحته مباشرة
    if (incomingCall.kind === 'captain') { setAdminOpenSignal((n) => n + 1); onCallHandled?.(); return; }
    let cancelled = false;
    (async () => {
      let g = [...gatherings, ...liveGatherings].find((x) => x.id === incomingCall.gatheringId);
      if (!g && incomingCall.gatheringId) {
        const { data } = await supabase.from('football_gatherings').select('*').eq('id', incomingCall.gatheringId).maybeSingle();
        g = (data as Gathering | null) ?? undefined;
      }
      if (cancelled) return;
      onCallHandled?.();
      if (!g || g.status !== 'active') { toast.info(L("انتهى هذا التجمّع")); return; }
      // نداء «تعال الآن» من الكابتن تعرضه بطاقة النداء الحيّة في أعلى الصفحة
      if (incomingCall.kind === 'call') return;
      if (isGatheringExpired(g)) { toast.info(L("بدأ هذا التجمّع")); return; }
      if (incomingCall.action === 'join') { void handleJoinGathering(g); return; }
      if (incomingCall.action === 'busy') { saveUserResponse(g, 'busy'); return; }
      if (hasUserResponded(g)) return;
      seenGatheringKeys.current.add(getGatheringKey(g));
      setAlertGathering(g);
      setShowAlertModal(true);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingCall, isLoading, gatherings, liveGatherings]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20" dir={DIR}>
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold text-foreground">{L("⚽ تجمعات كروية حسب ورديتك")}</h1>
        <p className="text-muted-foreground text-sm leading-relaxed">{L("لن تصلك تنبيهات لا تناسب دوامك")}</p>
      </div>

      {push.optout && (
        <div data-testid="football-optout-on" className="rounded-2xl border border-border bg-card p-4 space-y-2">
          <div className="font-bold text-foreground">{L("أوقفتَ تنبيهات الكورة")}</div>
          <p className="text-xs text-muted-foreground">{L("لن يصلك أي نداء. يمكنك إعادتها متى شئت.")}</p>
          <Button size="sm" onClick={() => push.setOptout(false)}>{L("أعد تشغيل التنبيهات")}</Button>
        </div>
      )}

      {push.supported && !push.enabled && !push.optout && (
        <div data-testid="push-prompt" className="rounded-2xl border border-orange-400/40 bg-orange-500/5 p-4 space-y-2">
          <div className="font-bold text-foreground">{L("🔔 فعّل تنبيه الكورة")}</div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {L("بدون التنبيه لن يصلك نداء التجمّع وأنت خارج التطبيق. يصلك فقط حين تكون متاحاً حسب جدولك.")}
          </p>
          <div className="flex items-center gap-3">
            <Button size="sm" disabled={push.busy} onClick={() => push.enable()}>{L("تفعيل التنبيهات")}</Button>
            <button data-testid="football-optout" className="text-xs text-muted-foreground underline" onClick={() => { if (window.confirm(L("إيقاف تنبيهات الكورة نهائياً؟ لن يصلك أي نداء حتى تعيد تشغيلها."))) void push.setOptout(true); }}>{L("لا أهتم — أوقفها نهائياً")}</button>
          </div>
          {push.error && <div className="text-xs text-destructive">{push.error}</div>}
        </div>
      )}

      {push.enabled && <FullScreenAllow />}

      {(isAdmin || roles.some((r) => r.role === 'captain' || r.role === 'lead_captain')) && (
        <FootballAdminPanel fields={fields} onChanged={loadGatherings} openSignal={adminOpenSignal} />
      )}

      {(reaction || reactionPending) && <FootballReaction kind={reaction} onDone={() => { setReaction(null); setReactionPending(false); }} />}

      {/* Live Gathering - Hero Section */}
      {liveGatherings.map(g => (
        <Card key={`call-${g.id}`} data-testid="call-card" className="border-orange-400/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center justify-between">
              <span>{L("📣 نداء التجمّع —")}{' '}{getFieldName(g.field_id)}</span>
              <Badge variant="secondary">{format(new Date(g.gathering_time), 'h:mm a', { locale: dfLocale })}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <GatheringCall
              gatheringId={g.id}
              gatheringTime={g.gathering_time}
              fieldName={getFieldName(g.field_id)}
              deviceId={deviceId}
              playerName={playerName}
              targets={getCallTargets(g)}
              requireName={runWithName}
              canCall={isCaptainOf(g.field_id, (g as { shift_group?: ShiftGroupId | null }).shift_group ?? null)}
            />
          </CardContent>
        </Card>
      ))}

      {activeGathering && (
        isActiveGatheringMinimized && !isCardExpanded(activeGathering) ? (
          // Minimized view - small clickable strip
          <Card 
            className="border border-primary/50 bg-primary/5 cursor-pointer hover:bg-primary/10 transition-all"
            onClick={() => toggleCardExpansion(activeGathering)}
          >
            <CardContent className="py-3 px-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse flex-shrink-0" />
                  <span className="font-medium text-sm">{getFieldName(activeGathering.field_id)}</span>
                  <Badge variant="secondary" className="text-xs">
                    {getGatheringRegistrationsCount(activeGathering.field_id)}{' '}{L("لاعب")}
                  </Badge>
                  <Badge variant="outline" className="text-xs font-mono">
                    {countdown[activeGathering.id] || '--:--'}
                  </Badge>
                  {activeGatheringResponse === 'joined' && (
                    <Badge variant="default" className="text-xs bg-green-500">
                      <CheckCircle className="w-3 h-3 me-1" />
                      {L("مسجل")}
                    </Badge>
                  )}
                  {activeGatheringResponse === 'busy' && (
                    <Badge variant="secondary" className="text-xs">
                      {L("مشغول")}
                    </Badge>
                  )}
                </div>
                <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              </div>
            </CardContent>
          </Card>
        ) : (
          // Full view
          <Card className="border-2 border-primary bg-gradient-to-br from-primary/10 via-primary/5 to-background overflow-hidden relative">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary via-green-400 to-primary animate-pulse" />
            
            {/* Collapse button if user has responded */}
            {isActiveGatheringMinimized && (
              <Button
                variant="ghost"
                size="sm"
                className="absolute top-2 left-2 z-10"
                onClick={() => toggleCardExpansion(activeGathering)}
              >
                <ChevronUp className="w-4 h-4" />
              </Button>
            )}
            
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse" />
                  <CardTitle className="text-lg text-primary">{L("تجمع حي الآن! 🔥")}</CardTitle>
                </div>
                <Badge variant="default" className="bg-green-500 text-white">
                  <Zap className="w-3 h-3 me-1" />
                  {L("مباشر")}
                </Badge>
              </div>
            </CardHeader>
            
            <CardContent className="space-y-4">
              {/* Field & Time Info */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="font-bold text-xl">{getFieldName(activeGathering.field_id)}</h3>
                  <p className="text-sm text-muted-foreground">
                    {format(new Date(activeGathering.gathering_time), 'EEEE d MMMM', { locale: dfLocale })}
                  </p>
                  {/* Play Time Display */}
                  <p className="text-sm font-bold text-primary">
                    {L("⏰ وقت اللعب:")}{' '}{format(new Date(activeGathering.gathering_time), 'h:mm a', { locale: dfLocale })}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {L("أنشأه:")}{' '}{activeGathering.created_by}
                  </p>
                </div>
                
                {/* Countdown Timer */}
                <div className="text-center bg-background/80 rounded-xl p-4 min-w-[140px]">
                  <p className="text-xs text-muted-foreground mb-1">{L("الوقت المتبقي")}</p>
                  <p className={`text-3xl font-bold font-mono ${
                    countdown[activeGathering.id] === L("بدأ!") 
                      ? 'text-green-500 animate-pulse' 
                      : 'text-primary'
                  }`}>
                    {countdown[activeGathering.id] || '--:--'}
                  </p>
                </div>
              </div>

              {/* Players Count */}
              <div className="flex items-center justify-center gap-2 py-3 bg-background/60 rounded-lg">
                <Users className="w-5 h-5 text-primary" />
                <span className="font-bold text-2xl text-primary">
                  {getGatheringRegistrationsCount(activeGathering.field_id)}
                </span>
                <span className="text-muted-foreground">{L("لاعب مسجل")}</span>
              </div>

              {/* Registered Players */}
              {getGatheringRegistrations(activeGathering.field_id).length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">{L("اللاعبون المسجلون:")}</p>
                  <div className="flex flex-wrap gap-2">
                    {getGatheringRegistrations(activeGathering.field_id).map(reg => (
                      <Badge 
                        key={reg.id} 
                        variant={reg.device_id === deviceId ? 'default' : 'secondary'}
                        className="text-sm py-1"
                      >
                        {reg.player_name}
                        {reg.device_id === deviceId && L(" (أنت)")}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex gap-3 pt-2">
                {isRegisteredForGathering(activeGathering.id, activeGathering.field_id) ? (
                  <>
                    <Button 
                      variant="outline" 
                      className="flex-1 border-green-500 text-green-600 bg-green-50 dark:bg-green-950/30"
                      disabled
                    >
                      <CheckCircle className="w-5 h-5 me-2" />
                      {L("أنت مسجل! ✓")}
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="icon"
                      className="text-destructive"
                      onClick={() => handleCancelRegistration(activeGathering.field_id)}
                    >
                      <XCircle className="w-5 h-5" />
                    </Button>
                  </>
                ) : (
                  <>
                    <Button 
                      className="flex-1 h-14 text-lg font-bold bg-gradient-to-r from-primary to-green-500 hover:from-primary/90 hover:to-green-500/90"
                      onClick={() => {
                        handleJoinGathering(activeGathering);
                      }}
                    >
                      {L("🏃 سأحضر!")}
                    </Button>
                    <Button 
                      variant="outline"
                      className="flex-1 h-14 text-lg"
                      onClick={() => {
                        saveUserResponse(activeGathering, 'busy');
                        toast.info(L("لعلها في المرة القادمة!"));
                      }}
                    >
                      {L("😅 مشغول")}
                    </Button>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        )
      )}

      {/* No Active Gathering */}
      {!activeGathering && (
        <Card className="border-dashed border-2">
          <CardContent className="py-8 text-center">
            <div className="text-4xl mb-3">😴</div>
            <p className="font-medium text-foreground">{L("لا يوجد تجمع حالياً")}</p>
            <p className="text-sm text-muted-foreground mt-1">{L("سجّل في ملعبك ليصلك إشعار عند وجود تجمع")}</p>
          </CardContent>
        </Card>
      )}

      {/* Shift Info Banner */}
      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="py-3 px-4">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-primary mt-0.5 shrink-0" />
            <div className="text-sm">
              <p className="text-foreground">
                {L("الإشعارات ستكون مناسبة لورديتك (")}<strong className="text-primary">{selectedGroup}</strong>{L(") المحفوظة في الإعدادات.")}
              </p>
              <Link to="/" className="text-primary hover:underline text-xs flex items-center gap-1 mt-1">
                <Settings className="w-3 h-3" />
                {L("غيّر ورديتك من الإعدادات")}
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Player Name Badge - Show saved name or edit button */}
      {playerName ? (
        <Card className="bg-muted/30">
          <CardContent className="py-3 px-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-primary" />
                <span className="text-sm">{L("اسمك:")}</span>
                <Badge variant="default" className="text-sm">{playerName}</Badge>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowNameDialog(true)}
              >
                <Settings className="w-4 h-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Name Input Dialog */}
      <Dialog open={showNameDialog} onOpenChange={setShowNameDialog}>
        <DialogContent className="max-w-sm" dir={DIR}>
          <DialogHeader>
            <DialogTitle className="text-center">{L("👤 اكتب اسمك")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <p className="text-sm text-muted-foreground text-center">
              {L("سيظهر اسمك للاعبين الآخرين عند التسجيل في التجمعات")}
            </p>
            <Input
              placeholder={L("اسمك (مثال: أبو محمد)")}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="text-start text-lg"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button 
              onClick={handleNameSubmit} 
              className="w-full"
              disabled={!playerName.trim()}
            >
              {L("حفظ الاسم")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Fields List */}
      {fields.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            <p>{L("لا توجد ملاعب حالياً")}</p>
            <p className="text-xs mt-1">{L("سيتم إضافة الملاعب من قبل المدير")}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <MapPin className="w-5 h-5 text-primary" />
            {L("الملاعب المتاحة")}
          </h2>
          {fields.map(field => {
            const subscribed = isSubscribed(field.id);
            const setting = getFieldSetting(field.id);
            const subscribersCount = getFieldSubscribersCount(field.id);
            
            return (
              <Card key={field.id} className={subscribed ? 'border-primary bg-primary/5' : ''}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-lg">{field.name}</h3>
                        {subscribed && (
                          <Badge variant="default" className="text-xs">{L("مسجّل ✓")}</Badge>
                        )}
                      </div>
                      
                      {field.location && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {field.location}
                        </p>
                      )}
                      
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        {setting && (
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {L("وقت اللعب:")}{' '}{formatTime(setting.play_time)}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          {subscribersCount}{' '}{L("مسجّل")}
                        </span>
                      </div>
                    </div>
                    
                    <Button
                      size="sm"
                      variant={subscribed ? 'destructive' : 'default'}
                      onClick={() => subscribed 
                        ? handleUnsubscribe(field.id)
                        : handleSubscribe(field.id)
                      }
                    >
                      {subscribed ? (
                        <>
                          <BellOff className="w-4 h-4 me-1" />
                          {L("إلغاء")}
                        </>
                      ) : (
                        <>
                          <Bell className="w-4 h-4 me-1" />
                          {L("سجّل معنا")}
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* My Subscriptions */}
      {getMySubscriptions().length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Bell className="w-4 h-4" />
              {L("تسجيلاتي")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {getMySubscriptions().map(sub => (
              <div key={sub.id} className="flex items-center justify-between p-2 bg-muted/50 rounded-lg">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{getFieldName(sub.field_id)}</Badge>
                  <Badge variant="secondary">{L("وردية")}{' '}{sub.shift_group}</Badge>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-destructive"
                  onClick={() => handleUnsubscribe(sub.field_id)}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Other Upcoming Gatherings */}
      {gatherings.filter(g => !isGatheringExpired(g)).length > 1 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{L("📅 تجمعات أخرى")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {gatherings.filter(g => !isGatheringExpired(g)).slice(1).map(gathering => (
              <Card key={gathering.id} className="bg-muted/30">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{getFieldName(gathering.field_id)}</Badge>
                        <Badge variant="secondary">{countdown[gathering.id]}</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {format(new Date(gathering.gathering_time), 'EEEE d MMMM - h:mm a', { locale: dfLocale })}
                      </p>
                    </div>
                    
                    {!isRegisteredForGathering(gathering.id, gathering.field_id) && isWithinAnnouncementWindow(gathering) && (
                      <Button
                        size="sm"
                        onClick={() => handleJoinGathering(gathering)}
                      >
                        {L("سأحضر!")}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Gathering Alert Modal with stable key */}
      {alertGathering && (
        <GatheringAlertModal
          key={getGatheringKey(alertGathering)}
          isOpen={showAlertModal}
          onClose={closeAlertModal}
          gathering={{
            ...alertGathering,
            field_name: getFieldName(alertGathering.field_id),
            play_time: format(new Date(alertGathering.gathering_time), 'h:mm a', { locale: dfLocale }),
          }}
          registrations={getGatheringRegistrations(alertGathering.field_id)}
          isRegistered={isRegisteredForGathering(alertGathering.id, alertGathering.field_id)}
          currentDeviceId={deviceId}
          onJoin={async () => {
            // Close modal FIRST
            closeAlertModal();
            // Then process
            if (!requireName('join', alertGathering)) return;
            await executeJoinGathering(alertGathering);
          }}
          onCancel={async () => {
            closeAlertModal();
            await handleCancelRegistration(alertGathering.field_id);
          }}
          onBusy={() => {
            // Close modal FIRST
            closeAlertModal();
            // Then save response
            saveUserResponse(alertGathering, 'busy');
            toast.info(L("لعلها في المرة القادمة!"));
          }}
        />
      )}
    </div>
  );
}
