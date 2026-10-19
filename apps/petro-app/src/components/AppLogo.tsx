import { useState, useEffect } from 'react';
import petroLogo from '@/assets/petro-rabigh-logo.png';
import { supabase } from '@/integrations/supabase/client';

interface AppLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  showBackground?: boolean;
}

export function AppLogo({ size = 'md', className = '', showBackground = false }: AppLogoProps) {
  const [useOriginalLogo, setUseOriginalLogo] = useState(true);

  useEffect(() => {
    const fetchLogoSetting = async () => {
      const { data } = await supabase
        .from('app_settings')
        .select('setting_value')
        .eq('setting_key', 'show_logo')
        .single();
      
      if (data) {
        const logoValue = typeof data.setting_value === 'string'
          ? data.setting_value.replace(/"/g, '') === 'true'
          : data.setting_value === true;
        setUseOriginalLogo(logoValue);
      }
    };
    
    fetchLogoSetting();
  }, []);

  const sizeClasses = {
    sm: 'h-10 w-10',
    md: 'h-16 w-16',
    lg: 'h-24 w-24'
  };

  const containerClasses = showBackground 
    ? 'bg-white/90 rounded-lg p-0.5' 
    : '';

  if (useOriginalLogo) {
    return (
      <img 
        src={petroLogo} 
        alt="Petro Rabigh" 
        className={`${sizeClasses[size]} object-contain ${containerClasses} ${className}`}
      />
    );
  }

  // White placeholder with same dimensions
  return (
    <div 
      className={`${sizeClasses[size]} bg-white rounded-xl shadow-lg flex items-center justify-center ${className}`}
      aria-label="App Logo"
    >
      <div className="w-3/4 h-3/4 bg-gradient-to-br from-primary/20 to-primary/40 rounded-lg" />
    </div>
  );
}
