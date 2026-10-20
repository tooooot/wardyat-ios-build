-- Add new columns to football_settings for recurring notifications
ALTER TABLE public.football_settings 
ADD COLUMN IF NOT EXISTS target_shifts text[] DEFAULT ARRAY['A', 'B', 'C', 'D'],
ADD COLUMN IF NOT EXISTS notification_days text[] DEFAULT ARRAY['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
ADD COLUMN IF NOT EXISTS notification_message text DEFAULT 'تجمع الكورة اليوم! 🏃⚽';

-- Add comment for documentation
COMMENT ON COLUMN public.football_settings.target_shifts IS 'الورديات المستهدفة بالإشعار';
COMMENT ON COLUMN public.football_settings.notification_days IS 'أيام الأسبوع لإرسال الإشعارات';
COMMENT ON COLUMN public.football_settings.notification_message IS 'رسالة الإشعار المخصصة';