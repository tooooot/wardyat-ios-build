import { L } from '@/i18n/L';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface ShiftLegendItem {
  type: string;
  label: string;
  short: string;
  bgColor: string;
  textColor: string;
  description: string;
}

const shiftItems: ShiftLegendItem[] = [
  { 
    type: 'morning', 
    label: L("دوام صبح"), 
    short: L("ص"), 
    bgColor: 'bg-amber-100 dark:bg-amber-900/50',
    textColor: 'text-amber-600 dark:text-amber-300',
    description: L("وردية الصباح")
  },
  { 
    type: 'afternoon', 
    label: L("دوام العصر"), 
    short: L("م"), 
    bgColor: 'bg-orange-100 dark:bg-emerald-900/50',
    textColor: 'text-orange-600 dark:text-emerald-300',
    description: L("وردية العصر")
  },
  { 
    type: 'night', 
    label: L("دوام ليل"), 
    short: L("ل"), 
    bgColor: 'bg-indigo-100 dark:bg-indigo-900/50',
    textColor: 'text-indigo-600 dark:text-indigo-300',
    description: L("وردية الليل")
  },
  { 
    type: 'off', 
    label: L("راحة"), 
    short: L("ر"),
    bgColor: 'bg-gray-100 dark:bg-gray-800',
    textColor: 'text-gray-600 dark:text-gray-400',
    description: L("يوم راحة")
  },
];

export function ShiftsLegendBar() {
  return (
    <div className="w-full overflow-x-auto scrollbar-hide">
      <div className="flex gap-2 px-1 py-2 min-w-max justify-center">
        {shiftItems.map((item) => (
          <Popover key={item.type}>
            <PopoverTrigger asChild>
              <button
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full ${item.bgColor} ${item.textColor} text-xs font-medium transition-all hover:scale-105 hover:shadow-md active:scale-95 whitespace-nowrap`}
              >
                <span className="text-sm">{item.short}</span>
                <span>{item.label}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent 
              className="w-auto p-3 text-sm text-center" 
              side="top"
              align="center"
            >
              <p className="font-medium">{item.label}</p>
              <p className="text-muted-foreground text-xs mt-1">{item.description}</p>
            </PopoverContent>
          </Popover>
        ))}
      </div>
    </div>
  );
}
