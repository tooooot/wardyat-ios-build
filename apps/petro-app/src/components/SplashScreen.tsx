import { L } from '@/i18n/L';
import { useState, useEffect } from 'react';
import petroLogo from '@/assets/petro-rabigh-logo.png';
import { supabase } from '@/integrations/supabase/client';

interface SplashScreenProps {
  onComplete: () => void;
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const [isVisible, setIsVisible] = useState(true);
  const [disclaimer, setDisclaimer] = useState(L("هذا التطبيق اجتهاد شخصي غير رسمي"));
  const [useOriginalLogo, setUseOriginalLogo] = useState(true);

  useEffect(() => {
    // Fetch settings from database
    const fetchSettings = async () => {
      const { data } = await supabase
        .from('app_settings')
        .select('setting_key, setting_value')
        .in('setting_key', ['disclaimer_text', 'show_logo']);
      
      if (data) {
        data.forEach(setting => {
          if (setting.setting_key === 'disclaimer_text' && setting.setting_value) {
            const value = typeof setting.setting_value === 'string' 
              ? setting.setting_value.replace(/"/g, '')
              : setting.setting_value;
            setDisclaimer(value as string);
          }
          if (setting.setting_key === 'show_logo') {
            const logoValue = typeof setting.setting_value === 'string'
              ? setting.setting_value.replace(/"/g, '') === 'true'
              : setting.setting_value === true;
            setUseOriginalLogo(logoValue);
          }
        });
      }
    };
    
    fetchSettings();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onComplete, 300);
    }, 1500);

    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div 
      className={`absolute inset-0 h-full w-full z-[100] flex flex-col items-center justify-center bg-gradient-to-br from-primary via-primary to-primary/90 transition-opacity duration-300 ${
        isVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div className="animate-scale-in flex flex-col items-center gap-6">
        <div className="w-28 h-28 bg-white rounded-3xl shadow-2xl flex items-center justify-center p-3">
          {useOriginalLogo ? (
            <img 
              src={petroLogo} 
              alt="Petro Rabigh" 
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-primary/30 to-primary/60 rounded-2xl" />
          )}
        </div>
        <div className="text-center">
          <h1 className="text-2xl font-bold text-white mb-1">{L("تقويم التشغيل")}</h1>
          <p className="text-white/70 text-sm">{L("بترو رابغ")}</p>
        </div>
        <div className="mt-4">
          <div className="w-8 h-8 border-3 border-white/30 border-t-white rounded-full animate-spin" />
        </div>
      </div>
      
      {/* Disclaimer at bottom */}
      <p className="absolute bottom-6 text-white/50 text-xs text-center px-4 max-w-xs">
        {disclaimer}
      </p>
    </div>
  );
}
