import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as bcrypt from "https://deno.land/x/bcrypt@v0.4.1/mod.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/** Backward-compatible password verifier.
 * - If stored value starts with "$2" → bcrypt hash → use bcrypt.compare
 * - Otherwise → legacy plaintext comparison (timing-safe)
 *
 * After admins run the migration to hash the password, all writes go through
 * the new path while existing plaintext deployments keep working.
 */
async function verifyPassword(input: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  if (stored.startsWith("$2")) {
    try { return await bcrypt.compare(input, stored); }
    catch { return false; }
  }
  // Constant-time legacy compare
  if (input.length !== stored.length) return false;
  let diff = 0;
  for (let i = 0; i < input.length; i++) {
    diff |= input.charCodeAt(i) ^ stored.charCodeAt(i);
  }
  return diff === 0;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { action, password, data } = await req.json();
    console.log('Admin action requested:', action);

    // Verify admin password
    const { data: settings, error: settingsError } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', 'admin_password')
      .single();

    if (settingsError) {
      console.error('Error fetching admin password:', settingsError);
      return new Response(
        JSON.stringify({ error: 'Failed to verify credentials' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const adminPassword = settings.setting_value;
    const ok = await verifyPassword(password, adminPassword);
    if (!ok) {
      console.log('Invalid admin password attempt');
      // Add a small delay to slow brute-force attempts
      await new Promise(r => setTimeout(r, 800));
      return new Response(
        JSON.stringify({ error: 'كلمة المرور غير صحيحة' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let result;

    switch (action) {
      case 'get_all_data':
        // Fetch all admin data
        const [salaryDates, holidays, bannedWords, appSettings, shiftSettings, footballFields, footballSettings, footballSubscriptions] = await Promise.all([
          supabase.from('salary_dates').select('*').order('month'),
          supabase.from('public_holidays').select('*').order('start_date'),
          supabase.from('banned_words').select('*').order('word'),
          supabase.from('app_settings').select('*'),
          supabase.from('shift_settings').select('*').order('group_name'),
          supabase.from('football_fields').select('*').order('name'),
          supabase.from('football_settings').select('*'),
          supabase.from('football_subscriptions').select('*').order('created_at'),
        ]);
        
        result = {
          salaryDates: salaryDates.data || [],
          holidays: holidays.data || [],
          bannedWords: bannedWords.data || [],
          settings: appSettings.data || [],
          shiftSettings: shiftSettings.data || [],
          footballFields: footballFields.data || [],
          footballSettings: footballSettings.data || [],
          footballSubscriptions: footballSubscriptions.data || [],
        };
        break;

      case 'update_salary_date':
        const { month, day } = data;
        const { error: salaryError } = await supabase
          .from('salary_dates')
          .update({ day, updated_at: new Date().toISOString() })
          .eq('month', month);
        
        if (salaryError) throw salaryError;
        result = { success: true, message: 'تم تحديث يوم الراتب' };
        break;

      case 'add_holiday':
        const { error: addHolidayError } = await supabase
          .from('public_holidays')
          .insert(data);
        
        if (addHolidayError) throw addHolidayError;
        result = { success: true, message: 'تم إضافة الإجازة' };
        break;

      case 'update_holiday':
        const { id: holidayId, ...holidayData } = data;
        const { error: updateHolidayError } = await supabase
          .from('public_holidays')
          .update({ ...holidayData, updated_at: new Date().toISOString() })
          .eq('id', holidayId);
        
        if (updateHolidayError) throw updateHolidayError;
        result = { success: true, message: 'تم تحديث الإجازة' };
        break;

      case 'delete_holiday':
        const { error: deleteHolidayError } = await supabase
          .from('public_holidays')
          .delete()
          .eq('id', data.id);
        
        if (deleteHolidayError) throw deleteHolidayError;
        result = { success: true, message: 'تم حذف الإجازة' };
        break;

      case 'add_banned_word':
        const { error: addWordError } = await supabase
          .from('banned_words')
          .insert({ word: data.word });
        
        if (addWordError) throw addWordError;
        result = { success: true, message: 'تم إضافة الكلمة المحظورة' };
        break;

      case 'delete_banned_word':
        const { error: deleteWordError } = await supabase
          .from('banned_words')
          .delete()
          .eq('id', data.id);
        
        if (deleteWordError) throw deleteWordError;
        result = { success: true, message: 'تم حذف الكلمة' };
        break;

      case 'delete_chat_message':
        const { error: deleteMsgError } = await supabase
          .from('chat_messages')
          .delete()
          .eq('id', data.id);
        
        if (deleteMsgError) throw deleteMsgError;
        result = { success: true, message: 'تم حذف الرسالة' };
        break;

      case 'update_setting':
      case 'update_app_setting':
        if (!data?.key || typeof data.key !== 'string') {
          throw new Error('Invalid setting key');
        }
        if (data.value === undefined) {
          throw new Error('Invalid setting value');
        }

        const { error: updateSettingError } = await supabase
          .from('app_settings')
          .upsert(
            {
              setting_key: data.key,
              setting_value: data.value,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'setting_key' }
          );

        if (updateSettingError) throw updateSettingError;
        result = { success: true, message: 'تم تحديث الإعداد' };
        break;

      case 'change_password':
        // Enforce minimum strength
        if (!data.newPassword || data.newPassword.length < 12) {
          return new Response(
            JSON.stringify({ error: 'كلمة المرور يجب أن لا تقل عن 12 حرفاً' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        // Hash the new password before storing — never store plaintext
        const hashed = await bcrypt.hash(data.newPassword);
        const { error: changePassError } = await supabase
          .from('app_settings')
          .update({ setting_value: JSON.stringify(hashed), updated_at: new Date().toISOString() })
          .eq('setting_key', 'admin_password');

        if (changePassError) throw changePassError;
        result = { success: true, message: 'تم تغيير كلمة المرور (مع تشفير)' };
        break;

      case 'get_visit_stats': {
        // Aggregate stats from app_visits (service-role bypasses RLS)
        const now = new Date();
        const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
        const weekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString();
        const monthAgo = new Date(now.getTime() - 30 * 24 * 3600 * 1000).toISOString();

        const [{ count: total }, { count: dau }, { count: wau }, { count: mau }, { count: pwa }, { data: recent }] = await Promise.all([
          supabase.from('app_visits').select('*', { count: 'exact', head: true }),
          supabase.from('app_visits').select('*', { count: 'exact', head: true }).gte('last_seen', dayAgo),
          supabase.from('app_visits').select('*', { count: 'exact', head: true }).gte('last_seen', weekAgo),
          supabase.from('app_visits').select('*', { count: 'exact', head: true }).gte('last_seen', monthAgo),
          supabase.from('app_visits').select('*', { count: 'exact', head: true }).eq('is_pwa', true),
          supabase.from('app_visits')
            .select('device_id, first_seen, last_seen, visit_count, language, is_pwa, user_agent')
            .order('last_seen', { ascending: false })
            .limit(50),
        ]);

        result = {
          total_devices: total ?? 0,
          dau: dau ?? 0,
          wau: wau ?? 0,
          mau: mau ?? 0,
          pwa_installs: pwa ?? 0,
          recent_50: recent ?? [],
        };
        break;
      }

      case 'update_shift_offset':
        const { group_name, offset_days } = data;
        const { error: shiftOffsetError } = await supabase
          .from('shift_settings')
          .update({ offset_days, updated_at: new Date().toISOString() })
          .eq('group_name', group_name);
        
        if (shiftOffsetError) throw shiftOffsetError;
        result = { success: true, message: `تم تحديث إزاحة المجموعة ${group_name}` };
        break;

      case 'update_shift_start_date':
        const { error: startDateError } = await supabase
          .from('app_settings')
          .upsert({ 
            setting_key: 'shift_start_date', 
            setting_value: JSON.stringify(data.start_date), 
            updated_at: new Date().toISOString() 
          }, { onConflict: 'setting_key' });
        
        if (startDateError) throw startDateError;
        result = { success: true, message: 'تم تحديث تاريخ البداية المرجعي' };
        break;

      case 'update_disclaimer':
        const { error: disclaimerError } = await supabase
          .from('app_settings')
          .upsert({ 
            setting_key: 'disclaimer_text', 
            setting_value: JSON.stringify(data.text), 
            updated_at: new Date().toISOString() 
          }, { onConflict: 'setting_key' });
        
        if (disclaimerError) throw disclaimerError;
        result = { success: true, message: 'تم تحديث نص الإخلاء' };
        break;

      case 'update_show_logo':
        const { error: logoError } = await supabase
          .from('app_settings')
          .upsert({ 
            setting_key: 'show_logo', 
            setting_value: data.show, 
            updated_at: new Date().toISOString() 
          }, { onConflict: 'setting_key' });
        
        if (logoError) throw logoError;
        result = { success: true, message: data.show ? 'تم تفعيل الشعار' : 'تم إخفاء الشعار' };
        break;

      // Football field management
      case 'add_football_field':
        const { name: fieldName, location: fieldLocation } = data;
        const { data: newField, error: addFieldError } = await supabase
          .from('football_fields')
          .insert({ name: fieldName, location: fieldLocation })
          .select()
          .single();
        
        if (addFieldError) throw addFieldError;
        
        // Create default settings for the new field
        if (newField) {
          await supabase.from('football_settings').insert({
            field_id: newField.id,
            play_time: '16:00:00',
            reminder_minutes: 120,
            is_active: true,
          });
        }
        
        result = { success: true, message: 'تم إضافة الملعب', field: newField };
        break;

      case 'delete_football_field':
        const { error: deleteFieldError } = await supabase
          .from('football_fields')
          .delete()
          .eq('id', data.id);
        
        if (deleteFieldError) throw deleteFieldError;
        result = { success: true, message: 'تم حذف الملعب' };
        break;

      case 'update_football_settings':
        const { field_id, play_time, reminder_minutes, is_active, target_shifts, notification_days, notification_message } = data;
        const updateData: any = { updated_at: new Date().toISOString() };
        
        if (play_time !== undefined) updateData.play_time = play_time;
        if (reminder_minutes !== undefined) updateData.reminder_minutes = reminder_minutes;
        if (is_active !== undefined) updateData.is_active = is_active;
        if (target_shifts !== undefined) updateData.target_shifts = target_shifts;
        if (notification_days !== undefined) updateData.notification_days = notification_days;
        if (notification_message !== undefined) updateData.notification_message = notification_message;
        
        const { error: updateFootballSettingsError } = await supabase
          .from('football_settings')
          .update(updateData)
          .eq('field_id', field_id);
        
        if (updateFootballSettingsError) throw updateFootballSettingsError;
        result = { success: true, message: 'تم تحديث إعدادات الملعب' };
        break;

      case 'delete_football_subscription':
        const { error: deleteSubError } = await supabase
          .from('football_subscriptions')
          .delete()
          .eq('id', data.id);
        
        if (deleteSubError) throw deleteSubError;
        result = { success: true, message: 'تم حذف الاشتراك' };
        break;

      // Scheduled notifications management
      case 'get_scheduled_notifications':
        const { data: scheduledNotifs, error: getScheduledError } = await supabase
          .from('scheduled_football_notifications')
          .select('*')
          .order('scheduled_date', { ascending: true });
        
        if (getScheduledError) throw getScheduledError;
        result = { success: true, notifications: scheduledNotifs || [] };
        break;

      case 'generate_scheduled_notifications':
        const { 
          field_id: genFieldId, 
          target_shift: genTargetShift, 
          play_time: genPlayTime, 
          frequency: genFrequency, 
          count: genCount, 
          notification_message: genMessage 
        } = data;
        
        // Delete existing notifications for this shift and field
        const { error: deleteOldError } = await supabase
          .from('scheduled_football_notifications')
          .delete()
          .eq('field_id', genFieldId)
          .eq('target_shift', genTargetShift);
        
        if (deleteOldError) throw deleteOldError;
        
        // Generate new notifications
        const notificationsToInsert = [];
        let currentDate = new Date();
        currentDate.setHours(0, 0, 0, 0);
        
        // Calculate interval based on frequency
        const frequencyMap: Record<string, number> = {
          'daily': 1,
          'every_2_days': 2,
          'every_3_days': 3,
          'weekly': 7
        };
        const intervalDays = frequencyMap[genFrequency as string] || 2;
        
        for (let i = 0; i < genCount; i++) {
          // Start from tomorrow
          currentDate.setDate(currentDate.getDate() + (i === 0 ? 1 : intervalDays));
          
          notificationsToInsert.push({
            field_id: genFieldId,
            target_shift: genTargetShift,
            play_time: genPlayTime || '16:00:00',
            scheduled_date: currentDate.toISOString().split('T')[0],
            frequency: genFrequency,
            notification_message: genMessage || 'تجمع الكورة اليوم! 🏃⚽',
            is_sent: false
          });
        }
        
        const { error: insertNotifsError } = await supabase
          .from('scheduled_football_notifications')
          .insert(notificationsToInsert);
        
        if (insertNotifsError) throw insertNotifsError;
        result = { success: true, message: `تم توليد ${genCount} إشعار للوردية ${genTargetShift}`, count: genCount };
        break;

      case 'delete_scheduled_notification':
        const { error: deleteNotifError } = await supabase
          .from('scheduled_football_notifications')
          .delete()
          .eq('id', data.id);
        
        if (deleteNotifError) throw deleteNotifError;
        result = { success: true, message: 'تم حذف الإشعار' };
        break;

      default:
        return new Response(
          JSON.stringify({ error: 'Unknown action' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }

    console.log('Admin action completed successfully:', action);
    return new Response(
      JSON.stringify(result),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Admin action error:', errorMessage);
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
