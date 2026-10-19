import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { Bell, Trash2, RefreshCw, Calendar, Clock, Hash } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ar } from 'date-fns/locale';

interface FootballField {
  id: string;
  name: string;
  location: string | null;
}

interface ScheduledNotification {
  id: string;
  field_id: string;
  target_shift: string;
  play_time: string;
  scheduled_date: string;
  frequency: string;
  notification_message: string;
  is_sent: boolean;
  created_at: string;
}

interface NotificationGeneratorProps {
  footballFields: FootballField[];
  callAdminAction: (action: string, data?: any) => Promise<any>;
}

const SHIFTS = ['A', 'B', 'C', 'D', 'OFF'];
const FREQUENCIES = [
  { value: 'daily', label: 'كل يوم' },
  { value: 'every_2_days', label: 'كل يومين' },
  { value: 'every_3_days', label: 'كل ٣ أيام' },
  { value: 'weekly', label: 'أسبوعياً' },
];

const SHIFT_LABELS: Record<string, string> = {
  'A': 'وردية A',
  'B': 'وردية B',
  'C': 'وردية C',
  'D': 'وردية D',
  'OFF': 'الأوف',
};

const NotificationGenerator = ({ footballFields, callAdminAction }: NotificationGeneratorProps) => {
  const [notifications, setNotifications] = useState<ScheduledNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('A');
  
  // Form state
  const [selectedShift, setSelectedShift] = useState('A');
  const [selectedField, setSelectedField] = useState('');
  const [playTime, setPlayTime] = useState('16:00');
  const [frequency, setFrequency] = useState('every_2_days');
  const [count, setCount] = useState(10);
  const [message, setMessage] = useState('تجمع الكورة اليوم! 🏃⚽');

  useEffect(() => {
    fetchNotifications();
  }, []);

  useEffect(() => {
    if (footballFields.length > 0 && !selectedField) {
      setSelectedField(footballFields[0].id);
    }
  }, [footballFields]);

  const fetchNotifications = async () => {
    try {
      const result = await callAdminAction('get_scheduled_notifications');
      setNotifications(result.notifications || []);
    } catch (error: any) {
      toast.error('فشل تحميل الإشعارات: ' + error.message);
    }
  };

  const handleGenerate = async () => {
    if (!selectedField) {
      toast.error('الرجاء اختيار الملعب');
      return;
    }

    if (count < 1 || count > 100) {
      toast.error('عدد الإشعارات يجب أن يكون بين 1 و 100');
      return;
    }

    setLoading(true);
    try {
      await callAdminAction('generate_scheduled_notifications', {
        field_id: selectedField,
        target_shift: selectedShift,
        play_time: playTime,
        frequency: frequency,
        count: count,
        notification_message: message,
      });
      
      toast.success(`تم توليد ${count} إشعار للوردية ${SHIFT_LABELS[selectedShift]}`);
      await fetchNotifications();
      setActiveTab(selectedShift);
    } catch (error: any) {
      toast.error('فشل توليد الإشعارات: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteNotification = async (id: string) => {
    try {
      await callAdminAction('delete_scheduled_notification', { id });
      setNotifications(prev => prev.filter(n => n.id !== id));
      toast.success('تم حذف الإشعار');
    } catch (error: any) {
      toast.error('فشل حذف الإشعار: ' + error.message);
    }
  };

  const getFieldName = (fieldId: string): string => {
    return footballFields.find(f => f.id === fieldId)?.name || 'ملعب';
  };

  const getNotificationsForShift = (shift: string): ScheduledNotification[] => {
    const today = new Date().toISOString().split('T')[0];
    return notifications
      .filter(n => n.target_shift === shift && n.scheduled_date >= today && !n.is_sent)
      .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  };

  const formatDate = (dateStr: string) => {
    try {
      return format(parseISO(dateStr), 'd MMMM yyyy', { locale: ar });
    } catch {
      return dateStr;
    }
  };

  const frequencyLabel = (freq: string) => {
    return FREQUENCIES.find(f => f.value === freq)?.label || freq;
  };

  return (
    <div className="space-y-4">
      {/* Generator Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="w-5 h-5" />
            مولد الإشعارات المجدولة
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Shift Selection */}
          <div className="space-y-2">
            <label className="text-sm font-medium">اختر الوردية</label>
            <div className="flex flex-wrap gap-2">
              {SHIFTS.map(shift => (
                <Button
                  key={shift}
                  type="button"
                  variant={selectedShift === shift ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedShift(shift)}
                  className="flex-1 min-w-[60px]"
                >
                  {SHIFT_LABELS[shift]}
                </Button>
              ))}
            </div>
          </div>

          {/* Field Selection */}
          <div className="space-y-2">
            <label className="text-sm font-medium">الملعب</label>
            <Select value={selectedField} onValueChange={setSelectedField}>
              <SelectTrigger>
                <SelectValue placeholder="اختر الملعب" />
              </SelectTrigger>
              <SelectContent>
                {footballFields.map(field => (
                  <SelectItem key={field.id} value={field.id}>
                    {field.name} {field.location && `(${field.location})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Time and Frequency */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1">
                <Clock className="w-3 h-3" />
                وقت اللعب
              </label>
              <Input
                type="time"
                value={playTime}
                onChange={(e) => setPlayTime(e.target.value)}
              />
            </div>
            
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                التكرار
              </label>
              <Select value={frequency} onValueChange={setFrequency}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FREQUENCIES.map(freq => (
                    <SelectItem key={freq.value} value={freq.value}>
                      {freq.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1">
                <Hash className="w-3 h-3" />
                العدد
              </label>
              <Input
                type="number"
                min={1}
                max={100}
                value={count}
                onChange={(e) => setCount(parseInt(e.target.value) || 1)}
              />
            </div>
          </div>

          {/* Message */}
          <div className="space-y-2">
            <label className="text-sm font-medium">رسالة الإشعار</label>
            <Input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="تجمع الكورة اليوم! 🏃⚽"
            />
          </div>

          {/* Preview */}
          <div className="p-3 bg-muted/50 rounded-lg border border-border">
            <p className="text-xs text-muted-foreground mb-1">معاينة:</p>
            <p className="text-sm">
              سيتم إنشاء <strong>{count}</strong> إشعار 
              لـ<strong>{SHIFT_LABELS[selectedShift]}</strong>
              {' '}في ملعب <strong>{getFieldName(selectedField)}</strong>
              {' '}الساعة <strong>{playTime}</strong>
              {' '}بتكرار <strong>{frequencyLabel(frequency)}</strong>
            </p>
          </div>

          {/* Generate Button */}
          <Button 
            onClick={handleGenerate} 
            disabled={loading || !selectedField}
            className="w-full gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'جاري التوليد...' : 'توليد الإشعارات'}
          </Button>

          <p className="text-xs text-muted-foreground text-center">
            ⚠️ توليد إشعارات جديدة سيحذف الإشعارات القديمة لنفس الوردية والملعب
          </p>
        </CardContent>
      </Card>

      {/* Notifications List by Shift */}
      <Card>
        <CardHeader>
          <CardTitle>الإشعارات المستقبلية</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-5 mb-4">
              {SHIFTS.map(shift => {
                const shiftNotifs = getNotificationsForShift(shift);
                return (
                  <TabsTrigger key={shift} value={shift} className="text-xs sm:text-sm">
                    {SHIFT_LABELS[shift]}
                    {shiftNotifs.length > 0 && (
                      <span className="mr-1 text-xs bg-primary/20 px-1.5 rounded-full">
                        {shiftNotifs.length}
                      </span>
                    )}
                  </TabsTrigger>
                );
              })}
            </TabsList>

            {SHIFTS.map(shift => {
              const shiftNotifs = getNotificationsForShift(shift);
              return (
                <TabsContent key={shift} value={shift}>
                  {shiftNotifs.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <Bell className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      <p>لا توجد إشعارات مجدولة لـ{SHIFT_LABELS[shift]}</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[400px] overflow-y-auto">
                      {shiftNotifs.map((notif) => (
                        <div
                          key={notif.id}
                          className="flex items-center justify-between p-3 bg-muted rounded-lg"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-medium text-sm">
                                {formatDate(notif.scheduled_date)}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {notif.play_time?.slice(0, 5)}
                              </span>
                              <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                                {getFieldName(notif.field_id)}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1 truncate">
                              {notif.notification_message}
                            </p>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteNotification(notif.id)}
                            className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>
              );
            })}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

export default NotificationGenerator;
