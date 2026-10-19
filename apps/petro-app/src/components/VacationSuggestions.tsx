import { useState } from 'react';
import { VacationSuggestion } from '@/types/shift';
import { Button } from '@/components/ui/button';
import { X, GraduationCap, Moon, Star, Flag, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

interface VacationSuggestionsProps {
  onSelect: (suggestion: VacationSuggestion) => void;
  onClose: () => void;
}

const suggestions: VacationSuggestion[] = [
  {
    id: '1',
    title: 'إجازة منتصف العام الدراسي',
    startDate: '2025-01-19',
    endDate: '2025-01-30',
    type: 'school',
  },
  {
    id: '2',
    title: 'إجازة الربيع',
    startDate: '2025-03-16',
    endDate: '2025-03-27',
    type: 'school',
  },
  {
    id: '3',
    title: 'شهر رمضان المبارك',
    startDate: '2025-02-28',
    endDate: '2025-03-29',
    type: 'ramadan',
  },
  {
    id: '4',
    title: 'إجازة عيد الفطر',
    startDate: '2025-03-30',
    endDate: '2025-04-06',
    type: 'eid',
  },
  {
    id: '5',
    title: 'إجازة عيد الأضحى',
    startDate: '2025-06-06',
    endDate: '2025-06-15',
    type: 'eid',
  },
  {
    id: '6',
    title: 'اليوم الوطني السعودي',
    startDate: '2025-09-23',
    endDate: '2025-09-23',
    type: 'national',
  },
  {
    id: '7',
    title: 'يوم التأسيس',
    startDate: '2025-02-22',
    endDate: '2025-02-22',
    type: 'national',
  },
];

const typeIcons: Record<VacationSuggestion['type'], React.ReactNode> = {
  school: <GraduationCap className="w-5 h-5" />,
  ramadan: <Moon className="w-5 h-5" />,
  eid: <Star className="w-5 h-5" />,
  national: <Flag className="w-5 h-5" />,
  custom: <Sparkles className="w-5 h-5" />,
};

const typeLabels: Record<VacationSuggestion['type'], string> = {
  school: 'إجازة مدرسية',
  ramadan: 'رمضان',
  eid: 'عيد',
  national: 'وطنية',
  custom: 'مخصصة',
};

const typeColors: Record<VacationSuggestion['type'], string> = {
  school: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
  ramadan: 'bg-purple-500/10 text-purple-600 border-purple-500/30',
  eid: 'bg-amber-500/10 text-amber-600 border-amber-500/30',
  national: 'bg-green-500/10 text-green-600 border-green-500/30',
  custom: 'bg-pink-500/10 text-pink-600 border-pink-500/30',
};

export function VacationSuggestions({ onSelect, onClose }: VacationSuggestionsProps) {
  return (
    <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center animate-fade-in">
      <div className="bg-card rounded-t-3xl sm:rounded-2xl shadow-2xl w-full sm:max-w-md max-h-[80vh] overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="sticky top-0 bg-card border-b border-border p-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">اقتراحات الإجازات</h2>
            <p className="text-sm text-muted-foreground">اختر إجازة لإضافتها</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-secondary transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-auto max-h-[60vh]">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion.id}
              onClick={() => {
                onSelect(suggestion);
                onClose();
              }}
              className={cn(
                'w-full p-4 rounded-xl border-2 text-right transition-all hover:scale-[1.02] active:scale-[0.98]',
                typeColors[suggestion.type]
              )}
            >
              <div className="flex items-start gap-3">
                <div className="mt-1">{typeIcons[suggestion.type]}</div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs px-2 py-0.5 rounded-full bg-current/10">
                      {typeLabels[suggestion.type]}
                    </span>
                  </div>
                  <h3 className="font-semibold">{suggestion.title}</h3>
                  <p className="text-sm opacity-75 mt-1">
                    {suggestion.startDate === suggestion.endDate
                      ? suggestion.startDate
                      : `${suggestion.startDate} - ${suggestion.endDate}`}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
