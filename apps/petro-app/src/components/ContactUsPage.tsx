import { L } from '@/i18n/L';
import { useState, useEffect } from 'react';
import { MessageCircle, ChevronLeft, Phone, User, Briefcase, Megaphone, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';

interface Contact {
  id: string;
  name: string;
  role: string;
  phone: string;
  message: string;
}

interface Announcement {
  text: string;
  isActive: boolean;
}

interface ContactUsPageProps {
  onBack: () => void;
}

const DEFAULT_ANNOUNCEMENT: Announcement = {
  text: L("نحتاج شخص يدير صفحة الكورة! 🏐 مرحباً بالجميع، نبحث عن متطوع نشيط يساعدنا في تنظيم مباريات كرة القدم وتنسيق الفرق. إذا كنت مهتم، تواصل معنا!"),
  isActive: true,
};

export function ContactUsPage({ onBack }: ContactUsPageProps) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [announcement, setAnnouncement] = useState<Announcement>(DEFAULT_ANNOUNCEMENT);
  const [loading, setLoading] = useState(true);
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState(false);

  // Load from database
  useEffect(() => {
    const loadData = async () => {
      try {
        const { data: settings } = await supabase
          .from('app_settings')
          .select('setting_key, setting_value')
          .in('setting_key', ['contacts', 'contact_announcement']);

        if (settings) {
          const contactsSetting = settings.find(s => s.setting_key === 'contacts');
          const announcementSetting = settings.find(s => s.setting_key === 'contact_announcement');

          if (contactsSetting?.setting_value) {
            setContacts(contactsSetting.setting_value as unknown as Contact[]);
          }
          if (announcementSetting?.setting_value) {
            setAnnouncement(announcementSetting.setting_value as unknown as Announcement);
          }
        }
      } catch (error) {
        console.error('Error loading contacts:', error);
      } finally {
        setLoading(false);
      }
    };

    // Check if user dismissed announcement this session
    const dismissed = sessionStorage.getItem('announcement_dismissed');
    if (dismissed === 'true') {
      setDismissedAnnouncement(true);
    }

    loadData();
  }, []);

  const openWhatsApp = (phone: string, message: string) => {
    const cleanPhone = phone.replace(/\D/g, '');
    const encodedMessage = encodeURIComponent(message);
    window.open(`https://wa.me/${cleanPhone}?text=${encodedMessage}`, '_blank');
  };

  const dismissAnnouncement = () => {
    setDismissedAnnouncement(true);
    sessionStorage.setItem('announcement_dismissed', 'true');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-muted-foreground">{L("جاري التحميل...")}</div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={onBack}
          className="p-2 rounded-xl bg-card border border-border hover:bg-accent/50 transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h2 className="text-xl font-bold text-foreground">{L("اتصل بنا")}</h2>
      </div>

      {/* Announcement Banner */}
      {announcement.isActive && announcement.text && !dismissedAnnouncement && (
        <div className="relative p-4 bg-gradient-to-r from-amber-500/20 to-orange-500/20 border border-amber-500/30 rounded-xl">
          <button
            onClick={dismissAnnouncement}
            className="absolute top-2 left-2 p-1 rounded-full hover:bg-black/10 transition-colors"
          >
            <X className="w-4 h-4 text-amber-700 dark:text-amber-300" />
          </button>
          <div className="flex items-start gap-3">
            <div className="p-2 bg-amber-500/20 rounded-lg flex-shrink-0">
              <Megaphone className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <h4 className="font-bold text-amber-700 dark:text-amber-300 mb-1">{L("إعلان هام! 📢")}</h4>
              <p className="text-sm text-amber-600/90 dark:text-amber-400/90 leading-relaxed">
                {announcement.text}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Contacts List */}
      <div className="space-y-3">
        {contacts.length === 0 ? (
          <div className="text-center py-12 bg-card rounded-xl border border-border">
            <Phone className="w-12 h-12 mx-auto text-muted-foreground/50 mb-3" />
            <p className="text-muted-foreground">{L("لا توجد جهات اتصال")}</p>
            <p className="text-sm text-muted-foreground/70">{L("يمكن إضافتها من لوحة التحكم")}</p>
          </div>
        ) : (
          contacts.map((contact) => (
            <div
              key={contact.id}
              className="p-4 bg-card rounded-xl border border-border"
            >
              <div className="flex items-start gap-3">
                <div className="p-3 bg-green-500/15 rounded-xl flex-shrink-0">
                  <User className="w-6 h-6 text-green-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-foreground">{contact.name}</h3>
                  {contact.role && (
                    <div className="flex items-center gap-1.5 mt-1">
                      <Briefcase className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">{contact.role}</span>
                    </div>
                  )}
                </div>
              </div>
              
              <Button
                onClick={() => openWhatsApp(contact.phone, contact.message)}
                className="w-full mt-4 bg-green-600 hover:bg-green-700 text-white gap-2"
              >
                <MessageCircle className="w-5 h-5" />
                {L("تواصل عبر واتساب")}
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}