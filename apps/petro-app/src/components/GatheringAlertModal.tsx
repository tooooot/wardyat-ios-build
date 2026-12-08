import { L, DIR, dfLocale } from '@/i18n/L';
import { useState, useEffect } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Users, Clock, MapPin, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { format, differenceInSeconds } from 'date-fns';

interface Registration {
  id: string;
  player_name: string;
  device_id: string;
}

interface GatheringAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  gathering: {
    id: string;
    field_id: string;
    field_name: string;
    gathering_time: string;
    shift_type: string;
    max_players: number;
    is_full: boolean;
    play_time?: string;
  } | null;
  registrations: Registration[];
  isRegistered: boolean;
  currentDeviceId: string;
  onJoin: () => Promise<void>;
  onCancel: () => Promise<void>;
  onBusy: () => void;
}

export function GatheringAlertModal({
  isOpen,
  onClose,
  gathering,
  registrations,
  isRegistered,
  currentDeviceId,
  onJoin,
  onCancel,
  onBusy,
}: GatheringAlertModalProps) {
  const [countdown, setCountdown] = useState('--:--');
  const [isLoading, setIsLoading] = useState(false);

  // Countdown timer
  useEffect(() => {
    if (!gathering) return;

    const updateCountdown = () => {
      const gatheringTime = new Date(gathering.gathering_time);
      const now = new Date();
      const totalSeconds = differenceInSeconds(gatheringTime, now);

      if (totalSeconds > 0) {
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        if (hours > 0) {
          setCountdown(`${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
        } else {
          setCountdown(`${minutes}:${seconds.toString().padStart(2, '0')}`);
        }
      } else {
        setCountdown(L("🎉 بدأ!"));
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [gathering]);

  const handleJoin = async () => {
    console.log('[GatheringAlertModal] handleJoin called');
    setIsLoading(true);
    try {
      await onJoin();
      // Parent handles closing
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = async () => {
    console.log('[GatheringAlertModal] handleCancel called');
    setIsLoading(true);
    try {
      await onCancel();
      // Parent handles closing
    } finally {
      setIsLoading(false);
    }
  };

  const handleBusy = () => {
    console.log('[GatheringAlertModal] handleBusy called');
    onBusy();
    // Parent handles closing
  };

  if (!gathering || !isOpen) return null;

  const playerCount = registrations.length;
  const maxPlayers = gathering.max_players || 20;
  const progressPercent = Math.min((playerCount / maxPlayers) * 100, 100);
  const isFull = playerCount >= maxPlayers || gathering.is_full;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-md p-0 overflow-hidden" dir={DIR}>
        {/* Header with gradient */}
        <div className="bg-gradient-to-br from-primary via-primary/90 to-green-500 text-primary-foreground p-6 text-center relative overflow-hidden">
          {/* Animated background circles */}
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute -top-4 -right-4 w-24 h-24 bg-white/10 rounded-full animate-pulse" />
            <div className="absolute -bottom-8 -left-8 w-32 h-32 bg-white/5 rounded-full animate-pulse delay-500" />
          </div>
          
          <div className="relative z-10">
            <div className="text-5xl mb-2">⚽</div>
            <h2 className="text-2xl font-bold mb-1">{L("تجمع الكورة!")}</h2>
            <p className="text-primary-foreground/80 text-sm">{L("وردية")}{' '}{gathering.shift_type}{' '}{L("- أنت أوف اليوم!")}</p>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {/* Field & Time Info */}
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-foreground">
                <MapPin className="w-4 h-4 text-primary" />
                <span className="font-bold text-lg">{gathering.field_name}</span>
              </div>
              <p className="text-sm text-muted-foreground">
                {format(new Date(gathering.gathering_time), 'EEEE d MMMM', { locale: dfLocale })}
              </p>
              {gathering.play_time && (
                <p className="text-sm font-bold text-primary">
                  {L("⏰ وقت اللعب:")}{' '}{gathering.play_time}
                </p>
              )}
            </div>

            {/* Countdown */}
            <div className="text-center bg-muted rounded-xl p-3 min-w-[100px]">
              <div className="flex items-center justify-center gap-1 text-xs text-muted-foreground mb-1">
                <Clock className="w-3 h-3" />
                <span>{L("الوقت المتبقي")}</span>
              </div>
              <p className={`text-2xl font-bold font-mono ${
                countdown === L("🎉 بدأ!") ? 'text-green-500 animate-pulse' : 'text-primary'
              }`}>
                {countdown}
              </p>
            </div>
          </div>

          {/* Player Count Progress */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" />
                <span>{L("اللاعبون المسجلون")}</span>
              </div>
              <span className={`font-bold ${isFull ? 'text-green-500' : 'text-primary'}`}>
                {playerCount} / {maxPlayers}
              </span>
            </div>
            <Progress value={progressPercent} className="h-3" />
            {isFull && (
              <p className="text-center text-green-500 font-bold text-sm animate-pulse">
                {L("🎉 اكتمل العدد!")}
              </p>
            )}
          </div>

          {/* Registered Players List */}
          {registrations.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">{L("اللاعبون:")}</p>
              <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
                {registrations.map((reg) => (
                  <Badge
                    key={reg.id}
                    variant={reg.device_id === currentDeviceId ? 'default' : 'secondary'}
                    className="text-sm py-1"
                  >
                    {reg.player_name}
                    {reg.device_id === currentDeviceId && L(" (أنت)")}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-3 pt-2">
            {isRegistered ? (
              <div className="space-y-2">
                <Button
                  variant="outline"
                  className="w-full h-14 border-green-500 text-green-600 bg-green-50 dark:bg-green-950/30 cursor-default"
                  disabled
                >
                  <CheckCircle className="w-5 h-5 me-2" />
                  {L("أنت مسجل! نراك هناك ✓")}
                </Button>
                <Button
                  variant="ghost"
                  className="w-full text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={handleCancel}
                  disabled={isLoading}
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin me-2" /> : <XCircle className="w-4 h-4 me-2" />}
                  {L("إلغاء التسجيل")}
                </Button>
              </div>
            ) : isFull ? (
              <Button
                variant="outline"
                className="w-full h-14"
                disabled
              >
                {L("😔 العدد مكتمل")}
              </Button>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Button
                  className="h-14 text-lg font-bold bg-gradient-to-r from-primary to-green-500 hover:from-primary/90 hover:to-green-500/90"
                  onClick={handleJoin}
                  disabled={isLoading}
                >
                  {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : L("🙋 سأحضر!")}
                </Button>
                <Button
                  variant="outline"
                  className="h-14 text-lg"
                  onClick={handleBusy}
                  disabled={isLoading}
                >
                  {L("😅 مشغول")}
                </Button>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
