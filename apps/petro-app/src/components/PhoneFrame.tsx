import { L } from '@/i18n/L';
import { ReactNode } from 'react';

interface PhoneFrameProps {
  children: ReactNode;
}

export function PhoneFrame({ children }: PhoneFrameProps) {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-gradient-to-br from-slate-100 via-slate-200 to-slate-300 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 p-8">
      {/* iPhone Frame */}
      <div className="relative">
        {/* Phone outer shell */}
        <div className="relative w-[375px] h-[812px] bg-black rounded-[55px] p-[12px] shadow-2xl">
          {/* Side buttons */}
          <div className="absolute -left-[3px] top-[120px] w-[3px] h-[30px] bg-slate-700 rounded-l-sm" />
          <div className="absolute -left-[3px] top-[170px] w-[3px] h-[55px] bg-slate-700 rounded-l-sm" />
          <div className="absolute -left-[3px] top-[235px] w-[3px] h-[55px] bg-slate-700 rounded-l-sm" />
          <div className="absolute -right-[3px] top-[150px] w-[3px] h-[80px] bg-slate-700 rounded-r-sm" />
          
          {/* Screen container */}
          <div className="relative w-full h-full bg-black rounded-[45px] overflow-hidden transform-gpu">
            {/* Dynamic Island */}
            <div className="absolute top-[12px] left-1/2 -translate-x-1/2 w-[120px] h-[35px] bg-black rounded-full z-50" />
            
            {/* App content */}
            <div className="w-full h-full overflow-auto bg-background">
              {children}
            </div>
          </div>
        </div>
        
        {/* Reflection effect */}
        <div className="absolute inset-0 rounded-[55px] bg-gradient-to-br from-white/10 to-transparent pointer-events-none" />
      </div>
      
      {/* App name label */}
      <div className="absolute bottom-6 text-center">
        <p className="text-muted-foreground text-sm font-medium">{L("تقويم التشغيل - بترو رابغ")}</p>
      </div>
    </div>
  );
}
