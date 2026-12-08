import { L } from '@/i18n/L';
import { useState } from 'react';
import { ShiftGroup } from '@/types/shift';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { AppLogo } from '@/components/AppLogo';

interface OnboardingScreenProps {
  onComplete: (group: ShiftGroup) => void;
}

const groups: ShiftGroup[] = ['A', 'B', 'C', 'D'];

export function OnboardingScreen({ onComplete }: OnboardingScreenProps) {
  const [selectedGroup, setSelectedGroup] = useState<ShiftGroup | null>(null);

  const handleStart = () => {
    if (selectedGroup) {
      onComplete(selectedGroup);
    }
  };

  return (
    <div className="absolute inset-0 h-full w-full bg-gradient-to-b from-primary/10 to-background flex flex-col items-center justify-center p-6 animate-fade-in">
      {/* Logo */}
      <div className="mb-8">
        <AppLogo size="lg" />
      </div>

      {/* Welcome Text */}
      <div className="text-center mb-10">
        <h1 className="text-3xl font-bold text-foreground mb-3">
          {L("أهلاً بك في تقويم التشغيل")}
        </h1>
        <p className="text-muted-foreground text-lg">
          {L("اختر مجموعتك لعرض جدول ورديتك")}
        </p>
      </div>

      {/* Group Selection */}
      <div className="grid grid-cols-2 gap-4 mb-10 w-full max-w-xs">
        {groups.map((group) => (
          <button
            key={group}
            onClick={() => setSelectedGroup(group)}
            className={cn(
              'h-24 rounded-2xl text-3xl font-bold transition-all duration-200',
              'border-2 shadow-lg',
              selectedGroup === group
                ? 'bg-primary text-primary-foreground border-primary scale-105 shadow-primary/30'
                : 'bg-card text-foreground border-border hover:border-primary/50 hover:bg-secondary'
            )}
          >
            {group}
          </button>
        ))}
      </div>

      {/* Start Button */}
      <Button
        onClick={handleStart}
        disabled={!selectedGroup}
        size="lg"
        className="w-full max-w-xs h-14 text-lg font-bold rounded-xl shadow-lg"
      >
        {L("ابدأ الآن")}
      </Button>

      {/* Footer */}
      <div className="mt-auto pt-8 text-center">
        <p className="text-xs text-muted-foreground">
          {L("يمكنك تغيير مجموعتك لاحقاً من الإعدادات")}
        </p>
      </div>
    </div>
  );
}
