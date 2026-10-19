/** Compact AR/EN language switcher.
 *  Saves choice to localStorage (key: petro_lang) and updates document.dir. */
import { useTranslation } from 'react-i18next';
import { setLanguage, type Lang } from '@/i18n';
import { Languages } from 'lucide-react';

export const LanguageToggle = () => {
  const { i18n } = useTranslation();
  const current = (i18n.language?.startsWith('en') ? 'en' : 'ar') as Lang;

  return (
    <div className="flex items-center justify-between bg-card border border-border rounded-xl px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
          <Languages className="w-5 h-5 text-primary" />
        </div>
        <div>
          <div className="font-bold text-sm">
            {current === 'ar' ? 'اللغة' : 'Language'}
          </div>
          <div className="text-xs text-muted-foreground">
            {current === 'ar' ? 'العربية / English' : 'Arabic / English'}
          </div>
        </div>
      </div>
      <div className="bg-secondary rounded-full p-1 flex gap-1">
        <button
          onClick={() => setLanguage('ar')}
          className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
            current === 'ar' ? 'bg-primary text-primary-foreground' : 'text-foreground/60'
          }`}
        >
          عربي
        </button>
        <button
          onClick={() => setLanguage('en')}
          className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
            current === 'en' ? 'bg-primary text-primary-foreground' : 'text-foreground/60'
          }`}
        >
          EN
        </button>
      </div>
    </div>
  );
};
