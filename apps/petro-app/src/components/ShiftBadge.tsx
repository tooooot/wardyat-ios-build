import { ShiftType, SHIFT_LABELS } from '@/types/shift';
import { cn } from '@/lib/utils';
import { Sun, Sunset, Moon, Coffee } from 'lucide-react';

interface ShiftBadgeProps {
  type: ShiftType;
  size?: 'sm' | 'md' | 'lg';
  showIcon?: boolean;
  showLabel?: boolean;
  className?: string;
}

const shiftStyles: Record<ShiftType, string> = {
  morning: 'bg-amber-100 text-amber-600 border-amber-400 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-600',
  afternoon: 'bg-orange-100 text-orange-600 border-orange-400 dark:bg-orange-900/40 dark:text-orange-300 dark:border-orange-600',
  night: 'bg-indigo-100 text-indigo-600 border-indigo-400 dark:bg-indigo-900/40 dark:text-indigo-300 dark:border-indigo-600',
  off: 'bg-gray-100 text-gray-500 border-gray-300 dark:bg-gray-800/40 dark:text-gray-400 dark:border-gray-600',
};

const ShiftIcon: Record<ShiftType, React.ReactNode> = {
  morning: <Sun className="w-4 h-4" />,
  afternoon: <Sunset className="w-4 h-4" />,
  night: <Moon className="w-4 h-4" />,
  off: <Coffee className="w-4 h-4" />,
};

export function ShiftBadge({ 
  type, 
  size = 'md', 
  showIcon = true, 
  showLabel = true,
  className 
}: ShiftBadgeProps) {
  const sizeStyles = {
    sm: 'px-1.5 py-0.5 text-xs gap-1',
    md: 'px-2.5 py-1 text-sm gap-1.5',
    lg: 'px-3 py-1.5 text-base gap-2',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-full border font-medium transition-all',
        shiftStyles[type],
        sizeStyles[size],
        className
      )}
    >
      {showIcon && ShiftIcon[type]}
      {showLabel && SHIFT_LABELS[type]}
    </span>
  );
}
