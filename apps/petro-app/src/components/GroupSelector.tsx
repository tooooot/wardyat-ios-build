import { ShiftGroup } from '@/types/shift';
import { cn } from '@/lib/utils';

interface GroupSelectorProps {
  selectedGroup: ShiftGroup;
  onGroupChange: (group: ShiftGroup) => void;
}

const groups: ShiftGroup[] = ['A', 'B', 'C', 'D'];

export function GroupSelector({ selectedGroup, onGroupChange }: GroupSelectorProps) {
  return (
    <div className="flex items-center gap-0.5 p-0.5 bg-white/20 rounded-lg">
      {groups.map((group) => (
        <button
          key={group}
          onClick={() => onGroupChange(group)}
          className={cn(
            'min-w-[32px] h-8 rounded-md font-bold text-xs transition-all duration-200 active:scale-95',
            selectedGroup === group
              ? 'bg-white text-primary shadow-sm'
              : 'text-white/80 hover:bg-white/20'
          )}
        >
          {group}
        </button>
      ))}
    </div>
  );
}
