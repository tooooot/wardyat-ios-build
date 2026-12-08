import { L, dfLocale } from '@/i18n/L';
import { useState } from 'react';
import { CalendarEvent } from '@/types/shift';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { X, Gift, Plane, Wallet } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface AddEventPanelProps {
  selectedDate: Date;
  onAdd: (event: Omit<CalendarEvent, 'id'>) => void;
  onClose: () => void;
}

const eventTypes: { type: CalendarEvent['type']; label: string; icon: React.ReactNode; color: string }[] = [
  { type: 'vacation', label: L("إجازة شخصية"), icon: <Plane className="w-5 h-5" />, color: 'bg-event-holiday/10 text-event-holiday border-event-holiday' },
  { type: 'occasion', label: L("مناسبة"), icon: <Gift className="w-5 h-5" />, color: 'bg-event-occasion/10 text-event-occasion border-event-occasion' },
  { type: 'salary', label: L("راتب"), icon: <Wallet className="w-5 h-5" />, color: 'bg-event-salary/10 text-event-salary border-event-salary' },
];

export function AddEventPanel({ selectedDate, onAdd, onClose }: AddEventPanelProps) {
  const [title, setTitle] = useState('');
  const [selectedType, setSelectedType] = useState<CalendarEvent['type']>('occasion');
  const [description, setDescription] = useState('');

  const handleSubmit = () => {
    if (!title.trim()) {
      toast({
        title: L("خطأ"),
        description: L("يرجى إدخال عنوان للحدث"),
        variant: 'destructive',
      });
      return;
    }

    onAdd({
      title: title.trim(),
      date: format(selectedDate, 'yyyy-MM-dd'),
      type: selectedType,
      description: description.trim() || undefined,
    });

    toast({
      title: L("تمت الإضافة"),
      description: L("تم إضافة الحدث بنجاح"),
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center animate-fade-in">
      <div className="bg-card rounded-t-3xl sm:rounded-2xl shadow-2xl w-full sm:max-w-md animate-slide-up">
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">{L("إضافة حدث")}</h2>
            <p className="text-sm text-muted-foreground">
              {format(selectedDate, 'EEEE، d MMMM yyyy', { locale: dfLocale })}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-secondary transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-5">
          {/* Event Type */}
          <div className="space-y-2">
            <Label className="text-sm text-muted-foreground">{L("نوع الحدث")}</Label>
            <div className="grid grid-cols-2 gap-2">
              {eventTypes.map((type) => (
                <button
                  key={type.type}
                  onClick={() => setSelectedType(type.type)}
                  className={cn(
                    'flex items-center gap-2 p-3 rounded-xl border-2 transition-all',
                    selectedType === type.type
                      ? type.color
                      : 'border-border bg-secondary/50 text-muted-foreground'
                  )}
                >
                  {type.icon}
                  <span className="font-medium">{type.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div className="space-y-2">
            <Label className="text-sm text-muted-foreground">{L("العنوان")}</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={L("مثال: إجازة مدرسية")}
              className="text-start"
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label className="text-sm text-muted-foreground">{L("ملاحظات (اختياري)")}</Label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={L("أي تفاصيل إضافية...")}
              className="text-start"
            />
          </div>

          {/* Note */}
          <p className="text-xs text-muted-foreground text-center">
            {L("هذه الأحداث خاصة بك فقط. الإجازات الرسمية تُدار من قبل الإدارة وتظهر تلقائياً.")}
          </p>

          {/* Submit */}
          <Button onClick={handleSubmit} className="w-full">
            {L("إضافة الحدث")}
          </Button>
        </div>
      </div>
    </div>
  );
}
