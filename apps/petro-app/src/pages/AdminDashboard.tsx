import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { Lock, Calendar, DollarSign, MessageSquareOff, Settings, Trash2, Plus, Save, Eye, EyeOff, Copy, AlertTriangle, Users, MapPin, Bell, Play, BellRing, Zap, ImageOff, MessageCircle, Phone, Send, TestTube } from 'lucide-react';
import NotificationGenerator from '@/components/admin/NotificationGenerator';
import { StatsTab } from '@/components/admin/StatsTab';
import { TrendingUp } from 'lucide-react';
import { format, parseISO, isBefore, startOfDay, eachDayOfInterval } from 'date-fns';
import { ar } from 'date-fns/locale';
import { ShiftGroup } from '@/types/shift';

interface SalaryDate {
  id: string;
  month: number;
  day: number;
}

interface Holiday {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  type: string;
  is_active: boolean;
}

interface BannedWord {
  id: string;
  word: string;
}

interface ShiftSetting {
  id: string;
  group_name: ShiftGroup;
  offset_days: number;
}

interface FootballField {
  id: string;
  name: string;
  location: string | null;
}

interface FootballSetting {
  id: string;
  field_id: string;
  play_time: string;
  reminder_minutes: number;
  is_active: boolean;
  target_shifts: string[];
  notification_days: string[];
  notification_message: string;
}

interface FootballSubscription {
  id: string;
  device_id: string;
  player_name: string;
  field_id: string;
  shift_group: string;
}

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

const monthNames = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

const currentYear = new Date().getFullYear();
const availableYears = [currentYear, currentYear + 1, currentYear + 2];

const AdminDashboard = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  
  // Data states
  const [salaryDates, setSalaryDates] = useState<SalaryDate[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [bannedWords, setBannedWords] = useState<BannedWord[]>([]);
  const [shiftSettings, setShiftSettings] = useState<ShiftSetting[]>([]);
  const [shiftStartDate, setShiftStartDate] = useState('2026-01-08');
  const [disclaimerText, setDisclaimerText] = useState('هذا التطبيق اجتهاد شخصي غير رسمي');
  const [showLogo, setShowLogo] = useState(true);
  
  // Contact states
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [announcement, setAnnouncement] = useState<Announcement>({ text: '', isActive: true });
  const [newContact, setNewContact] = useState({ name: '', role: '', phone: '', message: '' });
  
  // Football states
  const [footballFields, setFootballFields] = useState<FootballField[]>([]);
  const [footballSettings, setFootballSettings] = useState<FootballSetting[]>([]);
  const [footballSubscriptions, setFootballSubscriptions] = useState<FootballSubscription[]>([]);
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldLocation, setNewFieldLocation] = useState('');
  
  // New gathering form
  const [newGatheringFieldId, setNewGatheringFieldId] = useState('');
  const [newGatheringTime, setNewGatheringTime] = useState('16:00');
  const [newGatheringDate, setNewGatheringDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [newGatheringShifts, setNewGatheringShifts] = useState<string[]>(['A', 'B', 'C', 'D']);
  
  // Form states with default year set to next year
  const [selectedYear, setSelectedYear] = useState(currentYear + 1);
  const [newHoliday, setNewHoliday] = useState({ 
    title: '', 
    start_date: `${currentYear + 1}-01-01`, 
    end_date: `${currentYear + 1}-01-01`, 
    type: 'national' 
  });
  const [newBannedWord, setNewBannedWord] = useState('');
  const [newPassword, setNewPassword] = useState('');
  
  // Filter state for holidays list
  const [yearFilter, setYearFilter] = useState<number | 'all'>('all');

  // Group holidays by year
  const holidaysByYear = useMemo(() => {
    const grouped: Record<number, Holiday[]> = {};
    holidays.forEach(holiday => {
      const year = new Date(holiday.start_date).getFullYear();
      if (!grouped[year]) grouped[year] = [];
      grouped[year].push(holiday);
    });
    // Sort each year's holidays by date
    Object.keys(grouped).forEach(year => {
      grouped[parseInt(year)].sort((a, b) => 
        new Date(a.start_date).getTime() - new Date(b.start_date).getTime()
      );
    });
    return grouped;
  }, [holidays]);

  // Get available years from holidays
  const yearsInHolidays = useMemo(() => {
    return Object.keys(holidaysByYear).map(Number).sort((a, b) => b - a);
  }, [holidaysByYear]);

  // Filtered holidays based on year filter
  const filteredHolidays = useMemo(() => {
    if (yearFilter === 'all') return holidays;
    return holidays.filter(h => new Date(h.start_date).getFullYear() === yearFilter);
  }, [holidays, yearFilter]);

  const callAdminAction = async (action: string, data?: any) => {
    const { data: result, error } = await supabase.functions.invoke('admin-actions', {
      body: { action, password, data }
    });

    if (error) {
      throw new Error(error.message);
    }

    if (result.error) {
      throw new Error(result.error);
    }

    return result;
  };

  const handleLogin = async () => {
    if (!password.trim()) {
      toast.error('الرجاء إدخال كلمة المرور');
      return;
    }

    // Client-side rate limit: 5 attempts per 15 minutes (defense in depth)
    const RL_KEY = 'admin_login_attempts';
    const RL_WINDOW_MS = 15 * 60 * 1000;
    const RL_MAX = 5;
    try {
      const raw = localStorage.getItem(RL_KEY);
      const log = raw ? JSON.parse(raw) as number[] : [];
      const now = Date.now();
      const recent = log.filter((t) => now - t < RL_WINDOW_MS);
      if (recent.length >= RL_MAX) {
        const wait = Math.ceil((RL_WINDOW_MS - (now - recent[0])) / 60000);
        toast.error(`عدد محاولات كبير. حاول بعد ${wait} دقيقة.`);
        return;
      }
    } catch { /* ignore localStorage issues */ }

    setLoading(true);
    try {
      const result = await callAdminAction('get_all_data');
      // Success → clear rate-limit log
      try { localStorage.removeItem(RL_KEY); } catch {}
      setSalaryDates(result.salaryDates);
      setHolidays(result.holidays);
      setBannedWords(result.bannedWords);
      setShiftSettings(result.shiftSettings || []);
      setFootballFields(result.footballFields || []);
      setFootballSettings(result.footballSettings || []);
      setFootballSubscriptions(result.footballSubscriptions || []);
      
      // Get shift start date from settings
      const startDateSetting = result.settings?.find((s: any) => s.setting_key === 'shift_start_date');
      if (startDateSetting?.setting_value) {
        const dateValue = typeof startDateSetting.setting_value === 'string' 
          ? startDateSetting.setting_value.replace(/"/g, '')
          : startDateSetting.setting_value;
        setShiftStartDate(dateValue);
      }
      
      // Get disclaimer text from settings
      const disclaimerSetting = result.settings?.find((s: any) => s.setting_key === 'disclaimer_text');
      if (disclaimerSetting?.setting_value) {
        const textValue = typeof disclaimerSetting.setting_value === 'string' 
          ? disclaimerSetting.setting_value.replace(/"/g, '')
          : disclaimerSetting.setting_value;
        setDisclaimerText(textValue);
      }
      
      // Get show logo setting
      const logoSetting = result.settings?.find((s: any) => s.setting_key === 'show_logo');
      if (logoSetting?.setting_value !== undefined) {
        const logoValue = typeof logoSetting.setting_value === 'string'
          ? logoSetting.setting_value.replace(/"/g, '') === 'true'
          : logoSetting.setting_value === true;
        setShowLogo(logoValue);
      }
      
      // Get contacts from settings
      const contactsSetting = result.settings?.find((s: any) => s.setting_key === 'contacts');
      if (contactsSetting?.setting_value) {
        setContacts(contactsSetting.setting_value || []);
      }
      
      // Get announcement from settings
      const announcementSetting = result.settings?.find((s: any) => s.setting_key === 'contact_announcement');
      if (announcementSetting?.setting_value) {
        setAnnouncement(announcementSetting.setting_value || { text: '', isActive: true });
      }
      
      setIsAuthenticated(true);
      toast.success('تم تسجيل الدخول بنجاح');
    } catch (error: any) {
      // Record failed attempt for rate-limiting
      try {
        const RL_KEY = 'admin_login_attempts';
        const raw = localStorage.getItem(RL_KEY);
        const log: number[] = raw ? JSON.parse(raw) : [];
        log.push(Date.now());
        localStorage.setItem(RL_KEY, JSON.stringify(log.slice(-10)));
      } catch {}
      toast.error(error.message || 'فشل تسجيل الدخول');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateSalaryDate = async (month: number, day: number) => {
    try {
      await callAdminAction('update_salary_date', { month, day });
      setSalaryDates(prev => prev.map(s => s.month === month ? { ...s, day } : s));
      toast.success('تم تحديث يوم الراتب');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  // Update form dates when year changes
  const handleYearChange = (year: number) => {
    setSelectedYear(year);
    const startMonth = newHoliday.start_date.slice(5, 7);
    const startDay = newHoliday.start_date.slice(8, 10);
    const endMonth = newHoliday.end_date.slice(5, 7);
    const endDay = newHoliday.end_date.slice(8, 10);
    setNewHoliday({
      ...newHoliday,
      start_date: `${year}-${startMonth}-${startDay}`,
      end_date: `${year}-${endMonth}-${endDay}`
    });
  };

  const formatDateArabic = (dateStr: string) => {
    try {
      const date = parseISO(dateStr);
      return format(date, 'dd MMMM yyyy', { locale: ar });
    } catch {
      return dateStr;
    }
  };

  const isDateInPast = (dateStr: string) => {
    try {
      return isBefore(parseISO(dateStr), startOfDay(new Date()));
    } catch {
      return false;
    }
  };

  const handleAddHoliday = async () => {
    if (!newHoliday.title || !newHoliday.start_date || !newHoliday.end_date) {
      toast.error('الرجاء ملء جميع الحقول');
      return;
    }

    // Check if date is in the past
    if (isDateInPast(newHoliday.start_date)) {
      toast.warning('تنبيه: تاريخ البداية في الماضي!', {
        description: `هل أنت متأكد من إضافة إجازة بتاريخ ${formatDateArabic(newHoliday.start_date)}؟`
      });
    }

    try {
      await callAdminAction('add_holiday', newHoliday);
      const result = await callAdminAction('get_all_data');
      setHolidays(result.holidays);
      
      const yearAdded = new Date(newHoliday.start_date).getFullYear();
      toast.success(`تم إضافة الإجازة لعام ${yearAdded}`, {
        description: `${newHoliday.title}: ${formatDateArabic(newHoliday.start_date)} - ${formatDateArabic(newHoliday.end_date)}`
      });
      
      setNewHoliday({ 
        title: '', 
        start_date: `${selectedYear}-01-01`, 
        end_date: `${selectedYear}-01-01`, 
        type: 'national' 
      });
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleDeleteHoliday = async (id: string) => {
    try {
      await callAdminAction('delete_holiday', { id });
      setHolidays(prev => prev.filter(h => h.id !== id));
      toast.success('تم حذف الإجازة');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleCopyHolidaysToYear = async (fromYear: number, toYear: number) => {
    const holidaysToCopy = holidaysByYear[fromYear] || [];
    if (holidaysToCopy.length === 0) {
      toast.error(`لا توجد إجازات في عام ${fromYear}`);
      return;
    }

    try {
      let copiedCount = 0;
      for (const holiday of holidaysToCopy) {
        const newStartDate = holiday.start_date.replace(String(fromYear), String(toYear));
        const newEndDate = holiday.end_date.replace(String(fromYear), String(toYear));
        
        await callAdminAction('add_holiday', {
          title: holiday.title,
          start_date: newStartDate,
          end_date: newEndDate,
          type: holiday.type
        });
        copiedCount++;
      }
      
      const result = await callAdminAction('get_all_data');
      setHolidays(result.holidays);
      toast.success(`تم نسخ ${copiedCount} إجازة من ${fromYear} إلى ${toYear}`);
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleAddBannedWord = async () => {
    if (!newBannedWord.trim()) {
      toast.error('الرجاء إدخال كلمة');
      return;
    }

    try {
      await callAdminAction('add_banned_word', { word: newBannedWord.trim() });
      const result = await callAdminAction('get_all_data');
      setBannedWords(result.bannedWords);
      setNewBannedWord('');
      toast.success('تم إضافة الكلمة المحظورة');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleDeleteBannedWord = async (id: string) => {
    try {
      await callAdminAction('delete_banned_word', { id });
      setBannedWords(prev => prev.filter(w => w.id !== id));
      toast.success('تم حذف الكلمة');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleChangePassword = async () => {
    if (!newPassword.trim() || newPassword.length < 4) {
      toast.error('كلمة المرور يجب أن تكون 4 أحرف على الأقل');
      return;
    }

    try {
      await callAdminAction('change_password', { newPassword: newPassword.trim() });
      setPassword(newPassword.trim());
      setNewPassword('');
      toast.success('تم تغيير كلمة المرور');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleUpdateShiftOffset = async (groupName: ShiftGroup, offsetDays: number) => {
    try {
      await callAdminAction('update_shift_offset', { group_name: groupName, offset_days: offsetDays });
      setShiftSettings(prev => prev.map(s => 
        s.group_name === groupName ? { ...s, offset_days: offsetDays } : s
      ));
      toast.success(`تم تحديث إزاحة المجموعة ${groupName}`);
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleUpdateShiftStartDate = async (newDate: string) => {
    try {
      await callAdminAction('update_shift_start_date', { start_date: newDate });
      setShiftStartDate(newDate);
      toast.success('تم تحديث تاريخ البداية المرجعي');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleUpdateDisclaimer = async (text: string) => {
    try {
      await callAdminAction('update_disclaimer', { text });
      setDisclaimerText(text);
      toast.success('تم تحديث نص الإخلاء');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleUpdateShowLogo = async (show: boolean) => {
    try {
      await callAdminAction('update_show_logo', { show });
      setShowLogo(show);
      toast.success(show ? 'تم تفعيل الشعار' : 'تم إخفاء الشعار');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  // Football management functions
  const handleAddFootballField = async () => {
    if (!newFieldName.trim()) {
      toast.error('الرجاء إدخال اسم الملعب');
      return;
    }

    try {
      await callAdminAction('add_football_field', { 
        name: newFieldName.trim(), 
        location: newFieldLocation.trim() || null 
      });
      const result = await callAdminAction('get_all_data');
      setFootballFields(result.footballFields || []);
      setFootballSettings(result.footballSettings || []);
      setNewFieldName('');
      setNewFieldLocation('');
      toast.success('تم إضافة الملعب');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleDeleteFootballField = async (id: string) => {
    try {
      await callAdminAction('delete_football_field', { id });
      setFootballFields(prev => prev.filter(f => f.id !== id));
      setFootballSettings(prev => prev.filter(s => s.field_id !== id));
      setFootballSubscriptions(prev => prev.filter(s => s.field_id !== id));
      toast.success('تم حذف الملعب');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleUpdateFootballSettings = async (fieldId: string, updates: Partial<FootballSetting>) => {
    const currentSetting = footballSettings.find(s => s.field_id === fieldId);
    if (!currentSetting) return;

    try {
      await callAdminAction('update_football_settings', { 
        field_id: fieldId,
        ...updates
      });
      setFootballSettings(prev => prev.map(s => 
        s.field_id === fieldId ? { ...s, ...updates } : s
      ));
      toast.success('تم تحديث الإعدادات');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleTestFootballNotifications = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase.functions.invoke('football-notifications');
      if (error) throw error;
      
      console.log('Notification test result:', data);
      toast.success('تم اختبار الإشعارات', {
        description: `الوردية الحالية: ${data.currentShift}، الورديات المتاحة: ${data.shiftsNotWorking?.join(', ')}`
      });
    } catch (error: any) {
      console.error('Error testing notifications:', error);
      toast.error('فشل اختبار الإشعارات: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteFootballSubscription = async (id: string) => {
    try {
      await callAdminAction('delete_football_subscription', { id });
      setFootballSubscriptions(prev => prev.filter(s => s.id !== id));
      toast.success('تم حذف الاشتراك');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  // Create a new gathering manually
  const handleCreateGathering = async () => {
    if (!newGatheringFieldId) {
      toast.error('الرجاء اختيار ملعب');
      return;
    }
    
    if (newGatheringShifts.length === 0) {
      toast.error('الرجاء اختيار وردية واحدة على الأقل');
      return;
    }

    try {
      setLoading(true);
      
      // Create gathering time from date and time
      const gatheringDateTime = new Date(`${newGatheringDate}T${newGatheringTime}:00`);
      const fieldName = getFieldName(newGatheringFieldId);
      
      const { error } = await supabase.from('football_gatherings').insert({
        field_id: newGatheringFieldId,
        shift_type: newGatheringShifts.join(','),
        gathering_time: gatheringDateTime.toISOString(),
        expires_at: gatheringDateTime.toISOString(), // Expires at play time
        created_by: 'المدير',
        status: 'active',
        max_players: 20,
        is_full: false,
      });

      if (error) throw error;
      
      // Send push notification to targeted shifts
      try {
        const { error: pushError } = await supabase.functions.invoke('send-push-notification', {
          body: {
            title: `⚽ تجمع كورة - ${fieldName}`,
            body: `📍 ${fieldName} - ⏰ ${newGatheringTime} - الورديات: ${newGatheringShifts.join(', ')}`,
            targetShifts: newGatheringShifts,
            fieldId: newGatheringFieldId,
            data: { type: 'football_gathering', url: '/football' }
          }
        });
        
        if (pushError) {
          console.error('Push notification error:', pushError);
          toast.warning('تم إنشاء التجمع لكن فشل إرسال إشعار الجوال');
        } else {
          toast.success('🎉 تم إنشاء التجمع وإرسال الإشعارات!', {
            description: `سيتم إشعار اللاعبين في الورديات ${newGatheringShifts.join(', ')}`
          });
        }
      } catch (pushErr) {
        console.error('Push error:', pushErr);
        toast.success('تم إنشاء التجمع', {
          description: 'لكن فشل إرسال إشعارات الجوال'
        });
      }
      
      // Reset form
      setNewGatheringFieldId('');
      setNewGatheringTime('16:00');
      setNewGatheringShifts(['A', 'B', 'C', 'D']);
    } catch (error: any) {
      console.error('Error creating gathering:', error);
      toast.error('فشل إنشاء التجمع: ' + error.message);
    } finally {
      setLoading(false);
    }
  };
  
  // Test push notification to admin device only
  const [testDeviceId, setTestDeviceId] = useState('');
  const [pushSubscribersCount, setPushSubscribersCount] = useState(0);
  
  const loadPushSubscribersCount = async () => {
    const { count } = await supabase
      .from('push_subscriptions')
      .select('*', { count: 'exact', head: true })
      .eq('is_active', true)
      .eq('subscription_type', 'web_push');
    setPushSubscribersCount(count || 0);
  };
  
  const handleSendTestPush = async () => {
    if (!testDeviceId.trim()) {
      toast.error('الرجاء إدخال Device ID');
      return;
    }
    
    try {
      setLoading(true);
      const { data, error } = await supabase.functions.invoke('send-push-notification', {
        body: {
          title: '🧪 إشعار تجريبي',
          body: 'هذا إشعار تجريبي من لوحة التحكم',
          testDeviceId: testDeviceId.trim(),
          data: { type: 'test', url: '/football' }
        }
      });

      if (error) throw error;

      const sent = (data as any)?.sent ?? 0;
      const failed = (data as any)?.failed ?? 0;

      if (sent <= 0) {
        toast.error((data as any)?.message || `فشل الإرسال (فشل: ${failed})`);
        return;
      }

      toast.success(`تم إرسال الإشعار التجريبي! (نجح: ${sent}, فشل: ${failed})`);
    } catch (error: any) {
      console.error('Test push error:', error);
      toast.error('فشل إرسال الإشعار: ' + error.message);
    } finally {
      setLoading(false);
    }
  };
  
  useEffect(() => {
    if (isAuthenticated) {
      loadPushSubscribersCount();
    }
  }, [isAuthenticated]);

  const toggleGatheringShift = (shift: string) => {
    setNewGatheringShifts(prev => 
      prev.includes(shift) 
        ? prev.filter(s => s !== shift)
        : [...prev, shift]
    );
  };

  const getFieldName = (fieldId: string): string => {
    return footballFields.find(f => f.id === fieldId)?.name || 'ملعب';
  };

  const getFieldSetting = (fieldId: string): FootballSetting | undefined => {
    return footballSettings.find(s => s.field_id === fieldId);
  };

  // Calculate shift preview for a group
  const getShiftPreview = (groupName: ShiftGroup, offsetDays: number) => {
    const startDate = parseISO(shiftStartDate);
    const previewDays = eachDayOfInterval({
      start: new Date(2026, 0, 1), // January 1, 2026
      end: new Date(2026, 0, 7),   // January 7, 2026
    });

    const cycleLength = 28; // 7+3+7+2+7+2 = 28
    
    const getShiftType = (dayInCycle: number): string => {
      if (dayInCycle < 7) return 'صباح';
      if (dayInCycle < 10) return 'إجازة';
      if (dayInCycle < 17) return 'ليل';
      if (dayInCycle < 19) return 'إجازة';
      if (dayInCycle < 26) return 'مساء';
      return 'إجازة';
    };

    return previewDays.map(day => {
      const daysDiff = Math.floor((day.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
      let dayInCycle = (daysDiff + offsetDays) % cycleLength;
      if (dayInCycle < 0) dayInCycle += cycleLength;
      return {
        date: day,
        shift: getShiftType(dayInCycle)
      };
    });
  };

  // Contact management functions
  const handleAddContact = async () => {
    if (!newContact.name.trim() || !newContact.phone.trim()) {
      toast.error('الرجاء إدخال الاسم ورقم الهاتف');
      return;
    }

    const contact: Contact = {
      id: Date.now().toString(),
      name: newContact.name.trim(),
      role: newContact.role.trim(),
      phone: newContact.phone.trim(),
      message: newContact.message.trim() || `مرحباً ${newContact.name}، أتواصل معك بخصوص...`
    };

    const updatedContacts = [...contacts, contact];
    
    try {
      await callAdminAction('update_app_setting', { 
        key: 'contacts', 
        value: updatedContacts 
      });
      setContacts(updatedContacts);
      setNewContact({ name: '', role: '', phone: '', message: '' });
      toast.success('تم إضافة جهة الاتصال');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleDeleteContact = async (id: string) => {
    const updatedContacts = contacts.filter(c => c.id !== id);
    
    try {
      await callAdminAction('update_app_setting', { 
        key: 'contacts', 
        value: updatedContacts 
      });
      setContacts(updatedContacts);
      toast.success('تم حذف جهة الاتصال');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleUpdateAnnouncement = async () => {
    try {
      await callAdminAction('update_app_setting', { 
        key: 'contact_announcement', 
        value: announcement 
      });
      toast.success('تم حفظ الإعلان');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-4">
              <Lock className="w-8 h-8 text-primary" />
            </div>
            <CardTitle className="text-2xl">لوحة التحكم</CardTitle>
            <p className="text-muted-foreground">أدخل كلمة المرور للوصول</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                placeholder="كلمة المرور"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                className="pl-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <Button onClick={handleLogin} className="w-full" disabled={loading}>
              {loading ? 'جاري التحقق...' : 'دخول'}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">لوحة التحكم</h1>
          <Button variant="outline" onClick={() => setIsAuthenticated(false)}>
            تسجيل الخروج
          </Button>
        </div>

        <Tabs defaultValue="salary" className="w-full">
          <TabsList className="grid w-full grid-cols-8">
            <TabsTrigger value="salary" className="gap-1">
              <DollarSign className="w-4 h-4" />
              <span className="hidden sm:inline">الراتب</span>
            </TabsTrigger>
            <TabsTrigger value="shifts" className="gap-1">
              <Users className="w-4 h-4" />
              <span className="hidden sm:inline">الورديات</span>
            </TabsTrigger>
            <TabsTrigger value="football" className="gap-1">
              <span className="text-sm">⚽</span>
              <span className="hidden sm:inline">الكورة</span>
            </TabsTrigger>
            <TabsTrigger value="notifications" className="gap-1">
              <BellRing className="w-4 h-4" />
              <span className="hidden sm:inline">الإشعارات</span>
            </TabsTrigger>
            <TabsTrigger value="contacts" className="gap-1">
              <Phone className="w-4 h-4" />
              <span className="hidden sm:inline">اتصل بنا</span>
            </TabsTrigger>
            <TabsTrigger value="holidays" className="gap-1">
              <Calendar className="w-4 h-4" />
              <span className="hidden sm:inline">الإجازات</span>
            </TabsTrigger>
            <TabsTrigger value="banned" className="gap-1">
              <MessageSquareOff className="w-4 h-4" />
              <span className="hidden sm:inline">الحظر</span>
            </TabsTrigger>
            <TabsTrigger value="settings" className="gap-1">
              <Settings className="w-4 h-4" />
              <span className="hidden sm:inline">إعدادات</span>
            </TabsTrigger>
            <TabsTrigger value="stats" className="gap-1">
              <TrendingUp className="w-4 h-4" />
              <span className="hidden sm:inline">إحصائيات</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="salary" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>مواعيد الراتب الشهرية</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {salaryDates.map((salary) => (
                    <div key={salary.id} className="p-3 bg-muted rounded-lg space-y-2">
                      <p className="font-medium text-sm">{monthNames[salary.month - 1]}</p>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          min={1}
                          max={31}
                          value={salary.day}
                          onChange={(e) => {
                            const newDay = parseInt(e.target.value);
                            if (newDay >= 1 && newDay <= 31) {
                              handleUpdateSalaryDate(salary.month, newDay);
                            }
                          }}
                          className="w-16 h-8 text-center"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="shifts" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>إعدادات الورديات</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Reference Start Date */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">تاريخ البداية المرجعي</label>
                  <p className="text-xs text-muted-foreground">
                    هذا التاريخ هو نقطة البداية لحساب دورة الورديات (اليوم الذي تبدأ فيه المجموعة A وردية الصباح)
                  </p>
                  <Input
                    type="date"
                    value={shiftStartDate}
                    onChange={(e) => handleUpdateShiftStartDate(e.target.value)}
                    className="w-full max-w-xs"
                  />
                </div>

                {/* Group Offsets */}
                <div className="space-y-3">
                  <label className="text-sm font-medium">إزاحة المجموعات (بالأيام)</label>
                  <p className="text-xs text-muted-foreground">
                    الإزاحة تحدد موقع كل مجموعة في دورة الـ 28 يوم. غيّر القيمة لمطابقة الجدول الورقي.
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {(['A', 'B', 'C', 'D'] as ShiftGroup[]).map((group) => {
                      const setting = shiftSettings.find(s => s.group_name === group);
                      const offset = setting?.offset_days ?? 0;
                      return (
                        <div key={group} className="space-y-2 p-3 bg-muted rounded-lg">
                          <label className="font-bold text-lg block text-center">
                            مجموعة {group}
                          </label>
                          <Input
                            type="number"
                            min={0}
                            max={27}
                            value={offset}
                            onChange={(e) => {
                              const newOffset = parseInt(e.target.value);
                              if (newOffset >= 0 && newOffset <= 27) {
                                handleUpdateShiftOffset(group, newOffset);
                              }
                            }}
                            className="text-center font-mono text-lg"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Preview Table */}
                <div className="space-y-3">
                  <label className="text-sm font-medium">معاينة (يناير 2026)</label>
                  <p className="text-xs text-muted-foreground">
                    تحقق من مطابقة هذا الجدول للجدول الورقي
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="p-2 text-right">اليوم</th>
                          {(['A', 'B', 'C', 'D'] as ShiftGroup[]).map(group => (
                            <th key={group} className="p-2 text-center font-bold">{group}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {[1, 2, 3, 4, 5, 6, 7].map(day => (
                          <tr key={day} className="border-b border-border/50">
                            <td className="p-2 font-medium">{day} يناير</td>
                            {(['A', 'B', 'C', 'D'] as ShiftGroup[]).map(group => {
                              const setting = shiftSettings.find(s => s.group_name === group);
                              const offset = setting?.offset_days ?? 0;
                              const preview = getShiftPreview(group, offset);
                              const dayPreview = preview[day - 1];
                              const shiftColors: Record<string, string> = {
                                'صباح': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
                                'مساء': 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
                                'ليل': 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
                                'إجازة': 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
                              };
                              return (
                                <td key={group} className="p-2 text-center">
                                  <span className={`px-2 py-1 rounded text-xs font-medium ${shiftColors[dayPreview?.shift] || ''}`}>
                                    {dayPreview?.shift}
                                  </span>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="football" className="space-y-4">
            {/* Create New Gathering - Primary Feature */}
            <Card className="border-2 border-primary">
              <CardHeader className="bg-primary/5">
                <CardTitle className="flex items-center gap-2 text-primary">
                  <Zap className="w-5 h-5" />
                  إنشاء تجمع كورة الآن ⚽
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <p className="text-sm text-muted-foreground">
                  أنشئ تجمع جديد وسيتم إشعار اللاعبين المناسبين فوراً عبر Realtime!
                </p>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Field Selection */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">الملعب</label>
                    <select
                      value={newGatheringFieldId}
                      onChange={(e) => setNewGatheringFieldId(e.target.value)}
                      className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                    >
                      <option value="">اختر الملعب...</option>
                      {footballFields.map(field => (
                        <option key={field.id} value={field.id}>{field.name}</option>
                      ))}
                    </select>
                  </div>
                  
                  {/* Date */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">التاريخ</label>
                    <Input
                      type="date"
                      value={newGatheringDate}
                      onChange={(e) => setNewGatheringDate(e.target.value)}
                    />
                  </div>
                  
                  {/* Time */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">وقت اللعب</label>
                    <Input
                      type="time"
                      value={newGatheringTime}
                      onChange={(e) => setNewGatheringTime(e.target.value)}
                    />
                  </div>
                  
                  {/* Target Shifts */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">الورديات المستهدفة (الأوف)</label>
                    <div className="flex flex-wrap gap-2">
                      {['A', 'B', 'C', 'D', 'OFF'].map(shift => (
                        <Button
                          key={shift}
                          type="button"
                          size="sm"
                          variant={newGatheringShifts.includes(shift) ? 'default' : 'outline'}
                          onClick={() => toggleGatheringShift(shift)}
                        >
                          {shift}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
                
                <Button 
                  onClick={handleCreateGathering} 
                  disabled={loading || !newGatheringFieldId}
                  className="w-full h-12 text-lg gap-2 bg-gradient-to-r from-primary to-green-500 hover:from-primary/90 hover:to-green-500/90"
                >
                  <Zap className="w-5 h-5" />
                  {loading ? 'جاري الإنشاء...' : 'إنشاء التجمع وإشعار اللاعبين 🚀'}
                </Button>
              </CardContent>
            </Card>

            {/* Push Notification Testing */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TestTube className="w-4 h-4" />
                  اختبار إشعارات الجوال (Push)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-3 bg-secondary/50 rounded-lg">
                  <p className="text-sm font-medium text-foreground flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    عدد المشتركين في إشعارات الجوال: <span className="text-primary font-bold">{pushSubscribersCount}</span>
                  </p>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Device ID للاختبار</label>
                  <Input
                    value={testDeviceId}
                    onChange={(e) => setTestDeviceId(e.target.value)}
                    placeholder="الصق Device ID الخاص بجهازك هنا..."
                    dir="ltr"
                    className="font-mono text-xs"
                  />
                  <p className="text-xs text-muted-foreground">
                    💡 يمكنك نسخ Device ID من صفحة الكورة بعد تفعيل الإشعارات
                  </p>
                </div>
                
                <Button 
                  onClick={handleSendTestPush} 
                  disabled={loading || !testDeviceId.trim()}
                  className="w-full gap-2"
                  variant="outline"
                >
                  <Send className="w-4 h-4" />
                  {loading ? 'جاري الإرسال...' : 'إرسال إشعار تجريبي لهذا الجهاز'}
                </Button>
              </CardContent>
            </Card>

            {/* Notification Test */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="w-4 h-4" />
                  اختبار الإشعارات التلقائية
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  يتم إرسال الإشعارات تلقائيًا للاعبين المسجلين بناءً على وقت اللعب ووقت التذكير المحدد لكل ملعب.
                  سيتم إشعار اللاعبين الذين ليسوا في الوردية الحالية فقط.
                </p>
                <Button 
                  onClick={handleTestFootballNotifications} 
                  disabled={loading}
                  className="w-full gap-2"
                  variant="outline"
                >
                  <Play className="w-4 h-4" />
                  {loading ? 'جاري الاختبار...' : 'اختبار الإشعارات الآن'}
                </Button>
              </CardContent>
            </Card>

            {/* Add New Field */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  إضافة ملعب جديد
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-muted-foreground">اسم الملعب</label>
                    <Input
                      placeholder="مثال: ملعب السكن"
                      value={newFieldName}
                      onChange={(e) => setNewFieldName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">الموقع (اختياري)</label>
                    <Input
                      placeholder="مثال: بجوار المسجد"
                      value={newFieldLocation}
                      onChange={(e) => setNewFieldLocation(e.target.value)}
                    />
                  </div>
                </div>
                <Button onClick={handleAddFootballField} className="w-full gap-2">
                  <Plus className="w-4 h-4" />
                  إضافة الملعب
                </Button>
              </CardContent>
            </Card>

            {/* Fields List with Full Settings */}
            <Card>
              <CardHeader>
                <CardTitle>الملاعب والإشعارات المجدولة ({footballFields.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {footballFields.length === 0 ? (
                  <p className="text-muted-foreground text-center py-4">لا توجد ملاعب</p>
                ) : (
                  footballFields.map((field) => {
                    const setting = getFieldSetting(field.id);
                    const fieldSubs = footballSubscriptions.filter(s => s.field_id === field.id);
                    
                    const dayNames: Record<string, string> = {
                      sunday: 'الأحد',
                      monday: 'الاثنين',
                      tuesday: 'الثلاثاء',
                      wednesday: 'الأربعاء',
                      thursday: 'الخميس',
                      friday: 'الجمعة',
                      saturday: 'السبت',
                    };
                    
                    const allDays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
                    const allShifts = ['A', 'B', 'C', 'D'];
                    
                    return (
                      <div key={field.id} className="p-4 bg-muted rounded-lg space-y-4">
                        {/* Header */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className={`w-3 h-3 rounded-full ${setting?.is_active ? 'bg-green-500' : 'bg-red-500'}`} />
                            <div>
                              <h3 className="font-bold text-lg">{field.name}</h3>
                              {field.location && (
                                <p className="text-sm text-muted-foreground flex items-center gap-1">
                                  <MapPin className="w-3 h-3" />
                                  {field.location}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              variant={setting?.is_active ? 'default' : 'outline'}
                              size="sm"
                              onClick={() => handleUpdateFootballSettings(field.id, { is_active: !setting?.is_active })}
                            >
                              {setting?.is_active ? 'فعّال' : 'متوقف'}
                            </Button>
                            <Button
                              variant="destructive"
                              size="icon"
                              onClick={() => handleDeleteFootballField(field.id)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>

                        {/* Basic Settings */}
                        {setting && (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-border">
                            <div>
                              <label className="text-xs text-muted-foreground">وقت اللعب</label>
                              <Input
                                type="time"
                                value={setting.play_time}
                                onChange={(e) => handleUpdateFootballSettings(field.id, { play_time: e.target.value })}
                                className="h-8"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">الإشعار قبل (دقيقة)</label>
                              <Input
                                type="number"
                                value={setting.reminder_minutes}
                                onChange={(e) => handleUpdateFootballSettings(field.id, { reminder_minutes: parseInt(e.target.value) })}
                                className="h-8"
                              />
                            </div>
                            <div className="col-span-2 sm:col-span-1">
                              <label className="text-xs text-muted-foreground">رسالة الإشعار</label>
                              <Input
                                value={setting.notification_message || 'تجمع الكورة اليوم! 🏃⚽'}
                                onChange={(e) => handleUpdateFootballSettings(field.id, { notification_message: e.target.value })}
                                className="h-8"
                              />
                            </div>
                          </div>
                        )}

                        {/* Target Shifts */}
                        {setting && (
                          <div className="pt-3 border-t border-border">
                            <label className="text-xs text-muted-foreground mb-2 block">الورديات المستهدفة</label>
                            <div className="flex flex-wrap gap-2">
                              {allShifts.map(shift => {
                                const isSelected = (setting.target_shifts || allShifts).includes(shift);
                                return (
                                  <button
                                    key={shift}
                                    onClick={() => {
                                      const current = setting.target_shifts || allShifts;
                                      const newShifts = isSelected
                                        ? current.filter(s => s !== shift)
                                        : [...current, shift];
                                      handleUpdateFootballSettings(field.id, { target_shifts: newShifts });
                                    }}
                                    className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                                      isSelected 
                                        ? 'bg-primary text-primary-foreground' 
                                        : 'bg-background text-muted-foreground hover:bg-accent'
                                    }`}
                                  >
                                    وردية {shift}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Notification Days */}
                        {setting && (
                          <div className="pt-3 border-t border-border">
                            <label className="text-xs text-muted-foreground mb-2 block">أيام الإشعارات</label>
                            <div className="flex flex-wrap gap-2">
                              {allDays.map(day => {
                                const isSelected = (setting.notification_days || allDays).includes(day);
                                return (
                                  <button
                                    key={day}
                                    onClick={() => {
                                      const current = setting.notification_days || allDays;
                                      const newDays = isSelected
                                        ? current.filter(d => d !== day)
                                        : [...current, day];
                                      handleUpdateFootballSettings(field.id, { notification_days: newDays });
                                    }}
                                    className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                                      isSelected 
                                        ? 'bg-primary text-primary-foreground' 
                                        : 'bg-background text-muted-foreground hover:bg-accent'
                                    }`}
                                  >
                                    {dayNames[day]}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Notification Preview */}
                        {setting && (
                          <div className="pt-3 border-t border-border bg-background/50 p-3 rounded-lg">
                            <p className="text-xs text-muted-foreground mb-1">ملخص الإشعارات:</p>
                            <p className="text-sm">
                              {setting.is_active ? (
                                <>
                                  <span className="text-green-600 dark:text-green-400 font-medium">✓ فعّال</span>
                                  {' - '}
                                  إشعار في الساعة {setting.play_time?.slice(0, 5) || '16:00'} 
                                  {' (قبل '}{setting.reminder_minutes || 120}{' دقيقة)'}
                                  {' للورديات: '}{(setting.target_shifts || allShifts).join(', ')}
                                  {' في أيام: '}{(setting.notification_days || allDays).map(d => dayNames[d]).join('، ')}
                                </>
                              ) : (
                                <span className="text-red-600 dark:text-red-400 font-medium">✗ الإشعارات متوقفة</span>
                              )}
                            </p>
                          </div>
                        )}

                        {/* Subscribers by Shift */}
                        {fieldSubs.length > 0 && (
                          <div className="pt-3 border-t border-border">
                            <p className="text-sm font-medium mb-2">المسجلين ({fieldSubs.length})</p>
                            {allShifts.map(shift => {
                              const shiftSubs = fieldSubs.filter(s => s.shift_group === shift);
                              if (shiftSubs.length === 0) return null;
                              return (
                                <div key={shift} className="mb-2">
                                  <p className="text-xs text-muted-foreground mb-1">وردية {shift} ({shiftSubs.length})</p>
                                  <div className="flex flex-wrap gap-1">
                                    {shiftSubs.map(sub => (
                                      <div key={sub.id} className="flex items-center gap-1 bg-background px-2 py-0.5 rounded-full text-xs">
                                        <span>{sub.player_name}</span>
                                        <button
                                          onClick={() => handleDeleteFootballSubscription(sub.id)}
                                          className="hover:bg-destructive/20 rounded-full p-0.5 text-destructive"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="notifications">
            <NotificationGenerator 
              footballFields={footballFields}
              callAdminAction={callAdminAction}
            />
          </TabsContent>

          <TabsContent value="holidays" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>إضافة إجازة جديدة</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Year Quick Selection */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">اختر السنة</label>
                  <div className="flex gap-2">
                    {availableYears.map(year => (
                      <Button
                        key={year}
                        type="button"
                        variant={selectedYear === year ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => handleYearChange(year)}
                        className="flex-1"
                      >
                        {year}
                      </Button>
                    ))}
                  </div>
                </div>

                <Input
                  placeholder="اسم الإجازة"
                  value={newHoliday.title}
                  onChange={(e) => setNewHoliday({ ...newHoliday, title: e.target.value })}
                />
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-muted-foreground">تاريخ البداية</label>
                    <Input
                      type="date"
                      value={newHoliday.start_date}
                      onChange={(e) => {
                        const newDate = e.target.value;
                        setNewHoliday({ ...newHoliday, start_date: newDate });
                        // Update selected year to match
                        const year = new Date(newDate).getFullYear();
                        if (availableYears.includes(year)) {
                          setSelectedYear(year);
                        }
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">تاريخ النهاية</label>
                    <Input
                      type="date"
                      value={newHoliday.end_date}
                      onChange={(e) => setNewHoliday({ ...newHoliday, end_date: e.target.value })}
                    />
                  </div>
                </div>

                {/* Date Preview */}
                <div className="p-3 bg-muted/50 rounded-lg border border-border">
                  <p className="text-sm text-muted-foreground mb-1">معاينة التاريخ:</p>
                  <p className="font-medium text-primary">
                    {formatDateArabic(newHoliday.start_date)} → {formatDateArabic(newHoliday.end_date)}
                  </p>
                  {isDateInPast(newHoliday.start_date) && (
                    <div className="flex items-center gap-1 mt-2 text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="w-4 h-4" />
                      <span className="text-sm">تنبيه: هذا التاريخ في الماضي</span>
                    </div>
                  )}
                </div>

                <select
                  value={newHoliday.type}
                  onChange={(e) => setNewHoliday({ ...newHoliday, type: e.target.value })}
                  className="w-full p-2 border rounded-md bg-background"
                >
                  <option value="national">وطنية</option>
                  <option value="eid">عيد</option>
                  <option value="ramadan">رمضان</option>
                  <option value="school">مدرسية</option>
                </select>
                
                <Button onClick={handleAddHoliday} className="w-full gap-2">
                  <Plus className="w-4 h-4" />
                  إضافة إجازة لعام {selectedYear}
                </Button>
              </CardContent>
            </Card>

            {/* Copy Holidays Feature */}
            {yearsInHolidays.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Copy className="w-4 h-4" />
                    نسخ إجازات من سنة لأخرى
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {yearsInHolidays.map(fromYear => (
                      availableYears.filter(y => y !== fromYear && !yearsInHolidays.includes(y)).map(toYear => (
                        <Button
                          key={`${fromYear}-${toYear}`}
                          variant="outline"
                          size="sm"
                          onClick={() => handleCopyHolidaysToYear(fromYear, toYear)}
                          className="gap-1"
                        >
                          نسخ {fromYear} ← {toYear}
                        </Button>
                      ))
                    ))}
                    {yearsInHolidays.every(y => availableYears.every(ay => yearsInHolidays.includes(ay) || ay === y)) && (
                      <p className="text-sm text-muted-foreground">جميع السنوات تحتوي على إجازات</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>الإجازات الحالية ({filteredHolidays.length})</CardTitle>
                  <div className="flex gap-1">
                    <Button
                      variant={yearFilter === 'all' ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setYearFilter('all')}
                    >
                      الكل
                    </Button>
                    {yearsInHolidays.map(year => (
                      <Button
                        key={year}
                        variant={yearFilter === year ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setYearFilter(year)}
                      >
                        {year}
                      </Button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {filteredHolidays.length === 0 ? (
                  <p className="text-muted-foreground text-center py-4">لا توجد إجازات</p>
                ) : (
                  <div className="space-y-4">
                    {yearFilter === 'all' ? (
                      // Group by year when showing all
                      yearsInHolidays.map(year => (
                        <div key={year} className="space-y-2">
                          <h3 className="font-bold text-lg text-primary border-b border-border pb-1">
                            {year} ({holidaysByYear[year]?.length || 0} إجازات)
                          </h3>
                          <div className="space-y-2">
                            {holidaysByYear[year]?.map((holiday) => (
                              <div key={holiday.id} className="flex items-center justify-between p-3 bg-muted rounded-lg">
                                <div>
                                  <p className="font-medium">{holiday.title}</p>
                                  <p className="text-sm text-muted-foreground">
                                    {formatDateArabic(holiday.start_date)} - {formatDateArabic(holiday.end_date)}
                                  </p>
                                </div>
                                <Button
                                  variant="destructive"
                                  size="icon"
                                  onClick={() => handleDeleteHoliday(holiday.id)}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                    ) : (
                      // Flat list when filtered
                      <div className="space-y-2">
                        {filteredHolidays.map((holiday) => (
                          <div key={holiday.id} className="flex items-center justify-between p-3 bg-muted rounded-lg">
                            <div>
                              <p className="font-medium">{holiday.title}</p>
                              <p className="text-sm text-muted-foreground">
                                {formatDateArabic(holiday.start_date)} - {formatDateArabic(holiday.end_date)}
                              </p>
                            </div>
                            <Button
                              variant="destructive"
                              size="icon"
                              onClick={() => handleDeleteHoliday(holiday.id)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="contacts" className="space-y-4">
            {/* Announcement Management */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4" />
                  إعلان صفحة اتصل بنا
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-3">
                  <Switch
                    checked={announcement.isActive}
                    onCheckedChange={(checked) => setAnnouncement({ ...announcement, isActive: checked })}
                  />
                  <span className="text-sm text-muted-foreground">تفعيل الإعلان</span>
                </div>
                <Input
                  placeholder="نص الإعلان"
                  value={announcement.text}
                  onChange={(e) => setAnnouncement({ ...announcement, text: e.target.value })}
                />
                <Button onClick={handleUpdateAnnouncement} className="w-full gap-2">
                  <Save className="w-4 h-4" />
                  حفظ الإعلان
                </Button>
              </CardContent>
            </Card>

            {/* Add Contact */}
            <Card>
              <CardHeader>
                <CardTitle>إضافة جهة اتصال جديدة</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    placeholder="الاسم *"
                    value={newContact.name}
                    onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
                  />
                  <Input
                    placeholder="الدور (مثال: مسؤول الكورة)"
                    value={newContact.role}
                    onChange={(e) => setNewContact({ ...newContact, role: e.target.value })}
                  />
                </div>
                <Input
                  placeholder="رقم الهاتف مع رمز الدولة (مثال: 966512345678) *"
                  value={newContact.phone}
                  onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
                  dir="ltr"
                />
                <Input
                  placeholder="رسالة واتساب المخصصة (اختياري)"
                  value={newContact.message}
                  onChange={(e) => setNewContact({ ...newContact, message: e.target.value })}
                />
                <Button onClick={handleAddContact} className="w-full gap-2">
                  <Plus className="w-4 h-4" />
                  إضافة جهة الاتصال
                </Button>
              </CardContent>
            </Card>

            {/* Contacts List */}
            <Card>
              <CardHeader>
                <CardTitle>جهات الاتصال ({contacts.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {contacts.length === 0 ? (
                  <p className="text-muted-foreground text-center py-4">لا توجد جهات اتصال</p>
                ) : (
                  <div className="space-y-3">
                    {contacts.map((contact) => (
                      <div key={contact.id} className="flex items-center justify-between p-4 bg-muted rounded-lg">
                        <div className="flex-1">
                          <p className="font-semibold">{contact.name}</p>
                          {contact.role && (
                            <p className="text-sm text-muted-foreground">{contact.role}</p>
                          )}
                          <p className="text-xs text-muted-foreground/70 mt-1" dir="ltr">
                            {contact.phone}
                          </p>
                        </div>
                        <Button
                          variant="destructive"
                          size="icon"
                          onClick={() => handleDeleteContact(contact.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="banned" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>إضافة كلمة محظورة</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2">
                  <Input
                    placeholder="الكلمة المحظورة"
                    value={newBannedWord}
                    onChange={(e) => setNewBannedWord(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddBannedWord()}
                  />
                  <Button onClick={handleAddBannedWord}>
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>الكلمات المحظورة ({bannedWords.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {bannedWords.length === 0 ? (
                  <p className="text-muted-foreground text-center py-4">لا توجد كلمات محظورة</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {bannedWords.map((word) => (
                      <div key={word.id} className="flex items-center gap-1 bg-destructive/10 text-destructive px-3 py-1 rounded-full">
                        <span>{word.word}</span>
                        <button
                          onClick={() => handleDeleteBannedWord(word.id)}
                          className="hover:bg-destructive/20 rounded-full p-0.5"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="settings" className="space-y-4">
            {/* Logo Control */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ImageOff className="w-4 h-4" />
                  التحكم في الشعار
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs text-muted-foreground">
                  عند التفعيل يظهر شعار الشركة الأصلي، وعند الإيقاف يظهر شعار أبيض بديل بنفس المساحة في جميع الصفحات
                </p>
                <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                  <span className="font-medium">استخدام الشعار الأصلي</span>
                  <Switch
                    checked={showLogo}
                    onCheckedChange={handleUpdateShowLogo}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>نص الإخلاء (شاشة البداية)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs text-muted-foreground">
                  هذا النص يظهر أسفل شاشة البداية عند فتح التطبيق
                </p>
                <Input
                  placeholder="نص الإخلاء"
                  value={disclaimerText}
                  onChange={(e) => setDisclaimerText(e.target.value)}
                />
                <Button onClick={() => handleUpdateDisclaimer(disclaimerText)} className="w-full gap-2">
                  <Save className="w-4 h-4" />
                  حفظ النص
                </Button>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader>
                <CardTitle>تغيير كلمة المرور</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  type="password"
                  placeholder="كلمة المرور الجديدة"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <Button onClick={handleChangePassword} className="w-full gap-2">
                  <Save className="w-4 h-4" />
                  حفظ كلمة المرور
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="stats" className="space-y-4">
            <StatsTab password={password} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default AdminDashboard;
