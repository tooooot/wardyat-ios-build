import { L } from '@/i18n/L';
import { useState } from 'react';
import { ShiftConfig, ShiftPattern, ShiftGroup, DEFAULT_PATTERN } from '@/types/shift';
import { NotificationSettings as NotificationSettingsType } from '@/types/notifications';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { X, RotateCcw, Calendar, GraduationCap, Info } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { NotificationSettings } from '@/components/NotificationSettings';
import { CustomScheduleEditor } from '@/components/CustomScheduleEditor';
import { WidgetThemeSettings } from '@/components/WidgetThemeSettings';
import { OvertimeReminderSettings } from '@/components/OvertimeReminderSettings';
import { ReminderSettings } from '@/utils/overtimeReminder';
import { WorkLogsBackup } from '@/components/WorkLogsBackup';
import type { WorkLogMap } from '@/utils/workLogs';

interface SettingsPanelProps {
  config: ShiftConfig;
  selectedGroup?: ShiftGroup;
  onGroupChange?: (group: ShiftGroup) => void;
  onUpdate: (config: Partial<ShiftConfig>) => void;
  onClose?: () => void;
  isInline?: boolean;
  hijriPrimary?: boolean;
  onHijriPrimaryChange?: (value: boolean) => void;
  showSchoolHolidays?: boolean;
  onShowSchoolHolidaysChange?: (value: boolean) => void;
  showLegendBar?: boolean;
  onShowLegendBarChange?: (value: boolean) => void;
  notificationSettings?: NotificationSettingsType;
  onNotificationSettingsChange?: (settings: NotificationSettingsType) => void;
  defaultOvertimeHours?: number;
  onDefaultOvertimeHoursChange?: (hours: number) => void;
  onHoursSystemChange?: (h: 8 | 12) => void;
  reminder?: ReminderSettings;
  onReminderChange?: (patch: Partial<ReminderSettings>) => void;
  workLogs?: WorkLogMap;
  onRestoreWorkLogs?: (next: WorkLogMap) => void;
}

const groups: ShiftGroup[] = ['A', 'B', 'C', 'D'];

export function SettingsPanel({ 
  config, 
  selectedGroup, 
  onGroupChange, 
  onUpdate, 
  onClose,
  isInline = false,
  hijriPrimary = false,
  onHijriPrimaryChange,
  showSchoolHolidays = true,
  onShowSchoolHolidaysChange,
  showLegendBar = true,
  onShowLegendBarChange,
  notificationSettings,
  onNotificationSettingsChange,
  defaultOvertimeHours,
  onDefaultOvertimeHoursChange,
  onHoursSystemChange,
  reminder,
  workLogs,
  onRestoreWorkLogs,
  onReminderChange,
}: SettingsPanelProps) {
  const [pattern, setPattern] = useState<ShiftPattern>(config.pattern);
  const [salaryDay, setSalaryDay] = useState(config.salaryDay);

  const handleSave = () => {
    onUpdate({ pattern, salaryDay });
    toast({
      title: L("تم الحفظ"),
      description: L("تم حفظ الإعدادات بنجاح"),
    });
    onClose?.();
  };

  const handleReset = () => {
    setPattern(DEFAULT_PATTERN);
    setSalaryDay(27);
  };

  const updatePattern = (key: keyof ShiftPattern, value: number) => {
    setPattern(prev => ({ ...prev, [key]: value }));
  };

  const content = (
    <div className={cn("space-y-6", isInline ? "p-4" : "p-4")}>
      {/* Group Selection */}
      {selectedGroup && onGroupChange && (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold text-foreground">{L("المجموعة الحالية")}</h3>
          <div className="grid grid-cols-4 gap-2">
            {groups.map((group) => (
              <button
                key={group}
                onClick={() => onGroupChange(group)}
                className={cn(
                  'h-12 rounded-xl text-lg font-bold transition-all',
                  'border-2',
                  selectedGroup === group
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-card text-foreground border-border hover:border-primary/50'
                )}
              >
                {group}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Date Display Toggle */}
      {onHijriPrimaryChange && (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold text-foreground">{L("نوع التقويم")}</h3>
          <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/50 border border-border">
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-primary" />
              <div>
                <p className="font-medium text-foreground">{L("التاريخ الهجري كتاريخ رئيسي")}</p>
                <p className="text-sm text-muted-foreground">
                  {hijriPrimary ? L("يظهر التاريخ الهجري بحجم أكبر") : L("يظهر التاريخ الميلادي بحجم أكبر")}
                </p>
              </div>
            </div>
            <Switch
              checked={hijriPrimary}
              onCheckedChange={onHijriPrimaryChange}
            />
          </div>
        </div>
      )}

      {/* School Holidays Toggle */}
      {onShowSchoolHolidaysChange && (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold text-foreground">{L("العطل المدرسية")}</h3>
          <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/50 border border-border">
            <div className="flex items-center gap-3">
              <GraduationCap className="w-5 h-5 text-primary" />
              <div>
                <p className="font-medium text-foreground">{L("إظهار العطل المدرسية")}</p>
                <p className="text-sm text-muted-foreground">
                  {showSchoolHolidays ? L("تظهر العطل المدرسية في التقويم") : L("مخفية من التقويم")}
                </p>
              </div>
            </div>
            <Switch
              checked={showSchoolHolidays}
              onCheckedChange={onShowSchoolHolidaysChange}
            />
          </div>
        </div>
      )}

      {/* Legend Bar Toggle */}
      {onShowLegendBarChange && (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold text-foreground">{L("شريط الدليل")}</h3>
          <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/50 border border-border">
            <div className="flex items-center gap-3">
              <Info className="w-5 h-5 text-primary" />
              <div>
                <p className="font-medium text-foreground">{L("عرض دليل الألوان")}</p>
                <p className="text-sm text-muted-foreground">
                  {showLegendBar ? L("يظهر أعلى التقويم") : L("مخفي")}
                </p>
              </div>
            </div>
            <Switch
              checked={showLegendBar}
              onCheckedChange={onShowLegendBarChange}
            />
          </div>
        </div>
      )}

      {/* Notification Settings */}
      {notificationSettings && onNotificationSettingsChange && (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold text-foreground">{L("تنبيهات الدوام")}</h3>
          <NotificationSettings
            settings={notificationSettings}
            onUpdate={onNotificationSettingsChange}
          />
        </div>
      )}

      {/* Shift Pattern */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-foreground">{L("نمط الورديات")}</h3>
        
        {/* Morning */}
        <div className="p-4 rounded-xl bg-amber-100/50 dark:bg-amber-900/20 border border-amber-300/30 dark:border-amber-700/30">
          <h4 className="font-medium text-amber-600 dark:text-amber-400 mb-3">{L("دوام صبح")}</h4>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-sm text-muted-foreground">{L("أيام العمل")}</Label>
              <Input
                type="number"
                min="1"
                max="14"
                value={pattern.morningDays}
                onChange={(e) => updatePattern('morningDays', parseInt(e.target.value) || 1)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm text-muted-foreground">{L("أيام الراحة")}</Label>
              <Input
                type="number"
                min="0"
                max="7"
                value={pattern.morningOffDays}
                onChange={(e) => updatePattern('morningOffDays', parseInt(e.target.value) || 0)}
                className="mt-1"
              />
            </div>
          </div>
        </div>

        {/* Afternoon */}
        <div className="p-4 rounded-xl bg-orange-100/50 dark:bg-orange-900/20 border border-orange-300/30 dark:border-orange-700/30">
          <h4 className="font-medium text-orange-600 dark:text-orange-400 mb-3">{L("دوام العصر")}</h4>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-sm text-muted-foreground">{L("أيام العمل")}</Label>
              <Input
                type="number"
                min="1"
                max="14"
                value={pattern.afternoonDays}
                onChange={(e) => updatePattern('afternoonDays', parseInt(e.target.value) || 1)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm text-muted-foreground">{L("أيام الراحة")}</Label>
              <Input
                type="number"
                min="0"
                max="7"
                value={pattern.afternoonOffDays}
                onChange={(e) => updatePattern('afternoonOffDays', parseInt(e.target.value) || 0)}
                className="mt-1"
              />
            </div>
          </div>
        </div>

        {/* Night */}
        <div className="p-4 rounded-xl bg-indigo-100/50 dark:bg-indigo-900/20 border border-indigo-300/30 dark:border-indigo-700/30">
          <h4 className="font-medium text-indigo-600 dark:text-indigo-400 mb-3">{L("دوام ليل")}</h4>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-sm text-muted-foreground">{L("أيام العمل")}</Label>
              <Input
                type="number"
                min="1"
                max="14"
                value={pattern.nightDays}
                onChange={(e) => updatePattern('nightDays', parseInt(e.target.value) || 1)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm text-muted-foreground">{L("أيام الراحة")}</Label>
              <Input
                type="number"
                min="0"
                max="7"
                value={pattern.nightOffDays}
                onChange={(e) => updatePattern('nightOffDays', parseInt(e.target.value) || 0)}
                className="mt-1"
              />
            </div>
          </div>
        </div>
      </div>

      <WidgetThemeSettings />

      {reminder && onReminderChange && (
        <OvertimeReminderSettings settings={reminder} onChange={onReminderChange} />
      )}

      {workLogs && onRestoreWorkLogs && <WorkLogsBackup logs={workLogs} onRestore={onRestoreWorkLogs} />}

      {/* جدول مخصص — يُحفظ فوراً ولا يمس النمط أعلاه */}
      <CustomScheduleEditor
        custom={config.custom}
        onChange={(c) => onUpdate({ custom: c })}
        onHoursSystem={onHoursSystemChange}
      />

      {/* Salary Day */}
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-foreground">{L("يوم الراتب (للعدّاد عند عدم إعلان الشركة)")}</h3>
        <Input
          type="number"
          min="1"
          max="31"
          value={salaryDay}
          onChange={(e) => setSalaryDay(parseInt(e.target.value) || 1)}
        />
      </div>

      {/* Default overtime hours — يُحفظ فوراً */}
      {onDefaultOvertimeHoursChange && (
        <div className="space-y-2">
          <h3 className="text-lg font-semibold text-foreground">{L("ساعات العمل الإضافي الافتراضية")}</h3>
          <p className="text-xs text-muted-foreground">{L("تُسجَّل عند الضغط على «اشتغلت عملاً إضافياً» في أي يوم، ويمكن تعديلها لكل يوم.")}</p>
          <Input
            type="number"
            min="0.5"
            max="12"
            step="0.5"
            value={defaultOvertimeHours ?? 4}
            onChange={(e) => onDefaultOvertimeHoursChange(parseFloat(e.target.value))}
          />
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3 pt-4">
        <Button onClick={handleSave} className="flex-1">
          {L("حفظ التغييرات")}
        </Button>
        <Button variant="outline" onClick={handleReset}>
          <RotateCcw className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );

  if (isInline) {
    return content;
  }

  return (
    <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-auto animate-scale-in">
        {/* Header */}
        <div className="sticky top-0 bg-card border-b border-border p-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-foreground">{L("الإعدادات")}</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-secondary transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {content}
      </div>
    </div>
  );
}
