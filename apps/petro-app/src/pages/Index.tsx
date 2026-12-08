import { L, DIR } from '@/i18n/L';
import { Capacitor } from '@capacitor/core';
import { useState, useMemo, useEffect } from 'react';
import { useShiftConfig } from '@/hooks/useShiftConfig';
import { useWorkLogs } from '@/hooks/useWorkLogs';
import { usePaySettings } from '@/hooks/usePaySettings';
import { usePayRules } from '@/hooks/usePayRules';
import { useScheduleSync } from '@/hooks/useScheduleSync';
import { AddWidgetCard, WidgetButton } from '@/components/AddWidgetCard';
import { syncShiftWidget, onWidgetDay } from '@/utils/shiftWidget';
import { useReminderSettings } from '@/hooks/useReminderSettings';
import { syncOvertimeReminders, onReminderOpened } from '@/utils/overtimeReminderNative';
import { PayPeriodPage } from '@/components/PayPeriodPage';
import { ControlPanel } from '@/components/ControlPanel';
import { useAdminTodo } from '@/components/AdminGuide';
import { usePayrollCalendar } from '@/hooks/usePayrollCalendar';
import { isStubDay, withDerivedStub, applyCutoffSource } from '@/utils/payrollCalendar';
import { upcomingAnnual } from '@/utils/annualPayments';
import { useAuth } from '@/contexts/AuthContext';
import { dateKey } from '@/utils/workLogs';
import { LeaveMap, leaveCodeFromTitle, leaveTitle } from '@/utils/payPeriod';
import { useNotificationHistory } from '@/hooks/useNotificationHistory';
import { usePublicHolidays } from '@/hooks/usePublicHolidays';
import { OnboardingScreen } from '@/components/OnboardingScreen';
import { SplashScreen } from '@/components/SplashScreen';
import { BottomNav, TabType } from '@/components/BottomNav';
import { Calendar } from '@/components/Calendar';
import { HolidaysLegendBar } from '@/components/HolidaysLegendBar';
import { EventColorBar } from '@/components/EventColorBar';
import { ShiftsLegendBar } from '@/components/ShiftsLegendBar';
import { ShiftLegend } from '@/components/ShiftLegend';
import { EventsList } from '@/components/EventsList';
import { SettingsPanel } from '@/components/SettingsPanel';
import { AddEventPanel } from '@/components/AddEventPanel';
import { DayDetailSheet } from '@/components/DayDetailSheet';
import { getShiftForDate } from '@/utils/shiftCalculator';
import { isSameDay, parseISO as _parseISO, addDays } from 'date-fns';

import { NotificationPermissionBanner } from '@/components/NotificationPermissionBanner';
import { NotificationsPage } from '@/components/NotificationsPage';
import { CountdownsPage } from '@/components/CountdownsPage';
import { HomeFootballCard } from '@/components/HomeFootballCard';
import { HomeCountdownStrip, useSalaryDaysLeft } from '@/components/HomeCountdownStrip';
import { RemindersPage } from '@/components/RemindersPage';
import { FootballPage } from '@/components/FootballPage';
import { LoginPage } from '@/components/LoginPage';
import { useFootballCalls } from '@/hooks/useFootballCalls';
import type { FootballCallEvent } from '@/utils/footballCalls';
import { MorePage } from '@/components/MorePage';
import { LegendPage } from '@/components/LegendPage';
import { ContactUsPage } from '@/components/ContactUsPage';
import { ThemeToggle } from '@/components/ThemeToggle';
import { PhoneFrame } from '@/components/PhoneFrame';

import { Bell, Settings, ChevronRight } from 'lucide-react';
import { AppLogo } from '@/components/AppLogo';
import { isNativeApp } from '@/utils/capacitorPush';

const Index = () => {
  const {
    config,
    updateConfig,
    selectedGroup,
    setSelectedGroup,
    events,
    addEvent,
    setLeaveDays,
    removeEvent,
    hasOnboarded,
    completeOnboarding,
    hijriPrimary,
    setHijriPrimary,
    showSchoolHolidays,
    setShowSchoolHolidays,
    notificationSettings,
    setNotificationSettings,
    showLegendBar,
    setShowLegendBar,
    visibleHolidays,
    toggleHoliday,
  } = useShiftConfig();

  const { isAdmin, canEnterData, canEditCalendar, canEditPayroll, user: authUser } = useAuth();
  // ويدجت أندرويد: يُعاد حساب الجدول عند أي تغيير في الجدول أو المجموعة، وعند فتح التطبيق
  const { entries: payrollRaw, save: savePayroll, remove: removePayroll, error: payrollError } = usePayrollCalendar();
  const { settings: reminder, update: updateReminder } = useReminderSettings();
  const { settings: paySettings, update: updatePaySettings } = usePaySettings();
  const { rules: payRules, save: savePayRules } = usePayRules();
  const payrollEntries = useMemo(() => withDerivedStub(payrollRaw, payRules.stubDaysBefore), [payrollRaw, payRules.stubDaysBefore]);
  const cutoffEntries = useMemo(() => applyCutoffSource(payrollEntries, paySettings.cutoffSource, paySettings.cutoffDay).entries, [payrollEntries, paySettings.cutoffSource, paySettings.cutoffDay]);
  useScheduleSync(config, selectedGroup, paySettings.livesInHousing, paySettings.hoursSystem);
  const { logs: workLogs, setOvertime, clearOvertime, setShortfall, clearShortfall, setDetails, replaceLogs, defaultHours, setDefaultHours } = useWorkLogs();

  // تذكير العمل الإضافي: يُعاد جدولته عند تغيّر الجدول أو السجلات أو الإعدادات، وعند فتح التطبيق
  useEffect(() => {
    void syncOvertimeReminders(new Date(), selectedGroup, config, workLogs, reminder);
  }, [selectedGroup, config, workLogs, reminder]);

  // النقر على التذكير يفتح يوم الوردية المعني
  useEffect(() => {
    let off: () => void = () => {};
    let alive = true;
    onReminderOpened((key) => {
      setActiveTab('home');
      setSelectedDate(_parseISO(key));
      setShowDayDetail(true);
    }).then((fn) => { if (alive) off = fn; else fn(); });
    return () => { alive = false; off(); };
  }, []);

  const {
    notifications,
    unreadCount,
    addNotification,
    markAsRead,
    markAllAsRead,
    clearAll,
  } = useNotificationHistory();

  // Fetch holidays from database
  const { holidayEvents, holidaySummaries } = usePublicHolidays();

  // Calendar feed — ONE event per day (for cell coloring)
  const allEvents = useMemo(() => {
    const filteredHolidays = holidayEvents.filter(e => visibleHolidays.includes(e.filterId));
    // عطلك الشخصية (من كعب الراتب ← القواعد) تظهر في تقويمك أنت فقط
    const mine = paySettings.holidays.map((h) => ({ id: `my-holiday-${h.date}`, title: h.name, date: h.date, endDate: h.date, type: 'holiday' as const }));
    return [...filteredHolidays, ...mine, ...events];
  }, [events, visibleHolidays, holidayEvents, paySettings.holidays]);

  // ويدجت التقويم: يطابق تقويم التطبيق (أحداث، إجازة، عمل إضافي/ناقص)؛ يُعاد الإرسال عند تغيّر أي منها
  useEffect(() => { void syncShiftWidget(selectedGroup, config, { events: allEvents, workLogs, payroll: cutoffEntries, salaryDay: config.salaryDay }); }, [selectedGroup, config, allEvents, workLogs, cutoffEntries]);
  // الضغط على يوم في الويدجت يفتح ورقة اليوم نفسها
  useEffect(() => onWidgetDay((key) => {
    setActiveTab('home');
    setSelectedDate(_parseISO(key));
    setShowDayDetail(true);
  }), []);

  // Countdowns feed — ONE event per holiday (with start/end), so multi-day
  // events render as 2 rows (start + end), not N rows per day.
  const countdownEvents = useMemo(() => {
    const filteredSummaries = holidaySummaries.filter(e => visibleHolidays.includes(e.filterId));
    return [...filteredSummaries, ...events];
  }, [events, visibleHolidays, holidaySummaries]);

  // الإجازات والغيابات المسجّلة في التقويم برموزها (تقطع مكافأة اليوم السابع؛ المخصومة لا يُدفع أجرها)
  const leaves = useMemo<LeaveMap>(() => {
    const m: LeaveMap = {};
    for (const e of events) if (e.type === 'vacation') m[e.date.slice(0, 10)] = leaveCodeFromTitle(e.title);
    return m;
  }, [events]);

  const accountInitial = ((authUser?.user_metadata?.full_name || authUser?.user_metadata?.name || authUser?.email || '؟') as string).trim()[0]?.toUpperCase() ?? '؟';
  // يوم نزول كعب الراتب: إعلان الشركة، أو يوم أدخله المستخدم إن لم تعلن الشركة
  const payBadge = useMemo(() => {
    const now = new Date();
    return isStubDay(now, payrollEntries) || (payrollEntries.length === 0 && paySettings.stubDay != null && now.getDate() === paySettings.stubDay);
  }, [payrollEntries, paySettings.stubDay]);

  const [activeTab, setActiveTab] = useState<TabType>('home');
  const adminTodo = useAdminTodo(isAdmin, activeTab);
  const salaryDaysLeft = useSalaryDaysLeft(config.salaryDay, payrollEntries);
  const annualUp = useMemo(() => upcomingAnnual(new Date(), paySettings.annualPayments, paySettings.basicSalary), [paySettings.annualPayments, paySettings.basicSalary]);
  // نداء كورة وصل (إشعار/شاشة نداء): نفتح تبويب الكورة ونسلّمه الحدث ليعرض نافذة الرد
  const [incomingCall, setIncomingCall] = useState<FootballCallEvent | null>(null);
  useFootballCalls((e) => { setIncomingCall(e); setActiveTab('football'); });
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [showSplash, setShowSplash] = useState(true);
  const [showPhoneFrame, setShowPhoneFrame] = useState(false);

  // Show iPhone frame on desktop-like devices (mouse/trackpad), regardless of preview panel width.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mql = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 480px)');
    const update = () => setShowPhoneFrame(mql.matches);

    update();

    if ('addEventListener' in mql) {
      mql.addEventListener('change', update);
      return () => mql.removeEventListener('change', update);
    }

    // Safari fallback
    // @ts-expect-error - legacy MediaQueryList API
    mql.addListener(update);
    // @ts-expect-error - legacy MediaQueryList API
    return () => mql.removeListener(update);
  }, []);

  const [showDayDetail, setShowDayDetail] = useState(false);

  const handleDayClick = (date: Date) => {
    setSelectedDate(date);
    setShowDayDetail(true);
  };


  // Determine which content to show
  const content = showSplash ? (
    <SplashScreen onComplete={() => setShowSplash(false)} />
  ) : !hasOnboarded ? (
    <OnboardingScreen onComplete={completeOnboarding} />
  ) : (
    <div className="relative h-full flex flex-col bg-background overflow-hidden">
      <header className="flex-shrink-0 bg-gradient-to-b from-primary to-primary/95 text-primary-foreground shadow-lg safe-area-top">
        <div className="px-3 py-2">
          <div className="flex items-center gap-2">
            {/* Logo and Title */}
            <AppLogo size="sm" showBackground className="flex-shrink-0" />
            <div className="flex flex-col min-w-0 flex-1">
              <h1 className="text-sm font-bold truncate">{L("تقويم التشغيل")}</h1>
              <span className="text-[10px] opacity-80">{L("بترو رابغ")}</span>
            </div>

            {/* Theme Toggle */}
            <ThemeToggle />

            {/* (Football indicator removed — replaced by Books Feed in nav) */}

            {/* Notifications Bell */}
            <button
              onClick={() => setShowNotifications(true)}
              className="relative p-2 rounded-lg hover:bg-white/10 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-destructive text-destructive-foreground text-[10px] font-bold rounded-full flex items-center justify-center px-1">
                  {unreadCount > 9 ? '+9' : unreadCount}
                </span>
              )}
            </button>

            {/* الحساب — يفتح «المزيد» حيث الحساب في أعلاه */}
            <button
              onClick={() => setActiveTab('more')}
              aria-label={L("حسابي")}
              className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 transition-colors text-sm font-bold flex items-center justify-center"
            >
              {accountInitial}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-hidden flex flex-col pb-24 safe-area-bottom">
        {activeTab === 'home' && (
          <div className="flex-1 flex flex-col overflow-y-auto p-3 gap-2">
            {/* العدّاد: كم يوم للراتب وقفل الراتب وأقرب إجازة */}
            <HomeCountdownStrip salaryDay={config.salaryDay} payroll={cutoffEntries} events={countdownEvents} onOpen={() => setActiveTab('countdowns')} />

            <HomeFootballCard group={selectedGroup} onOpen={() => setActiveTab('football')} />

            <AddWidgetCard />

            <button onClick={() => setActiveTab('legend')} data-testid="legend-open" className="self-start rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-foreground/70">{L("ⓘ شرح الألوان والعطل")}</button>

            {/* Calendar */}
            <div>
              <Calendar
                selectedGroup={selectedGroup}
                config={config}
                events={allEvents}
                hijriPrimary={hijriPrimary}
                workLogs={workLogs}
                onDayClick={handleDayClick}
              />
            </div>

            <WidgetButton />

            {!Capacitor.isNativePlatform() && (
            <button
              data-testid="get-app"
              onClick={() => (window as unknown as { petroShowSheet?: () => void }).petroShowSheet?.()}
              className="mx-auto flex shrink-0 items-center gap-2 rounded-full bg-primary px-5 py-2 text-xs font-bold text-primary-foreground"
            >
              {L("📲 حمّل التطبيق")}
            </button>
            )}

          </div>
        )}

        {activeTab === 'events' && (
          <div className="flex-1 overflow-auto p-4 space-y-4">
            <button
              onClick={() => setActiveTab('more')}
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-2"
            >
              <ChevronRight className="w-4 h-4" />
              <span className="text-sm">{L("رجوع")}</span>
            </button>
            <button
              onClick={() => { setSelectedDate(new Date()); setShowAddEvent(true); }}
              data-testid="add-event"
              className="w-full rounded-xl bg-primary py-2.5 text-sm font-bold text-primary-foreground"
            >{L("＋ إضافة حدث أو إجازة")}</button>
            <EventsList events={events} onRemove={removeEvent} />
          </div>
        )}

        {activeTab === 'countdowns' && (
          <div className="flex-1 overflow-auto p-4">
            <CountdownsPage salaryDay={config.salaryDay} events={countdownEvents} payroll={cutoffEntries} annual={annualUp} />
          </div>
        )}

        {activeTab === 'reminders' && (
          <div className="flex-1 overflow-auto p-4">
            <button
              onClick={() => setActiveTab('more')}
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-4"
            >
              <ChevronRight className="w-4 h-4" />
              <span className="text-sm">{L("رجوع")}</span>
            </button>
            <NotificationPermissionBanner
              onPermissionGranted={() => {
                addNotification({ title: L("تم تفعيل الإشعارات"), body: L("ستصلك الآن تذكيرات بمواعيد الدوام"), type: 'general' });
              }}
            />
            <RemindersPage
              notificationSettings={notificationSettings}
              onNotificationSettingsChange={setNotificationSettings}
            />
          </div>
        )}

        {activeTab === 'legend' && (
          <div className="flex-1 overflow-auto p-4">
            <button
              onClick={() => setActiveTab('more')}
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-4"
            >
              <ChevronRight className="w-4 h-4" />
              <span className="text-sm">{L("رجوع")}</span>
            </button>
            <div className="space-y-3">
              <HolidaysLegendBar visibleHolidays={visibleHolidays} onToggleHoliday={toggleHoliday} />
              <EventColorBar />
              <ShiftsLegendBar />
              <LegendPage />
            </div>
          </div>
        )}


        {activeTab === 'more' && (
          <div className="flex-1 overflow-auto p-4">
            <MorePage
              onNavigate={(page) => setActiveTab(page)}
              onOpenSettings={() => setShowSettings(true)}
              livesInHousing={paySettings.livesInHousing}
              onSetHousing={(v) => updatePaySettings({ livesInHousing: v })}
              groupLabel={L("مجموعة {0}", selectedGroup)}
              adminTodo={adminTodo}
            />
          </div>
        )}

        {activeTab === 'payperiod' && (
          <div className="flex-1 overflow-auto p-4">
            <PayPeriodPage
              logs={workLogs}
              config={config}
              group={selectedGroup}
              settings={paySettings}
              onUpdateSettings={updatePaySettings}
              payroll={payrollEntries}
              leaves={leaves}
              rules={payRules}
              onSetLeaveRange={(from, to, code) => {
                const days: string[] = [];
                for (let d = _parseISO(from); d <= _parseISO(to) && days.length < 400; d = addDays(d, 1)) days.push(dateKey(d));
                setLeaveDays(days, code ? leaveTitle(code) : null);
              }}
            />
          </div>
        )}

        {activeTab === 'controlpanel' && (
          <div className="flex-1 overflow-auto p-4">
            <ControlPanel
              onBack={() => setActiveTab('more')}
              onNavigate={setActiveTab}
              payrollRaw={payrollRaw}
              payrollError={payrollError}
              savePayroll={savePayroll}
              removePayroll={removePayroll}
              payRules={payRules}
              savePayRules={savePayRules}
            />
          </div>
        )}

        {activeTab === 'contact' && (
          <div className="flex-1 overflow-auto p-4">
            <ContactUsPage onBack={() => setActiveTab('more')} />
          </div>
        )}

        {activeTab === 'football' && (
          <div className="flex-1 overflow-y-auto p-4 pb-24">
            {authUser ? (
              <FootballPage incomingCall={incomingCall} onCallHandled={() => setIncomingCall(null)} />
            ) : (
              <div data-testid="football-login" className="rounded-2xl border border-border bg-card p-5 text-center space-y-3" dir={DIR}>
                <div className="text-4xl">⚽</div>
                <h2 className="text-lg font-bold text-foreground">{L("تجمعات كروية حسب ورديتك")}</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {L("لن تصلك تنبيهات لا تناسب دوامك")}</p>
                <LoginPage embedded />
              </div>
            )}
          </div>
        )}

      </main>

      {/* Bottom Navigation */}
      <BottomNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        payBadge={payBadge}
        countdownDays={salaryDaysLeft}
        adminTodo={adminTodo}
        position={showPhoneFrame ? 'absolute' : 'fixed'}
      />

      {/* Notifications Panel */}
      {showNotifications && (
        <div className="absolute inset-0 z-50 bg-background animate-fade-in">
          <div className="h-full flex flex-col safe-area-top safe-area-bottom">
            {/* Notifications Header */}
            <div className="flex-shrink-0 bg-primary text-primary-foreground px-4 py-3 flex items-center gap-3">
              <button
                onClick={() => setShowNotifications(false)}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <span className="text-lg">→</span>
              </button>
              <h1 className="font-bold">{L("الإشعارات")}</h1>
            </div>
            
            <NotificationsPage
              notifications={notifications}
              onMarkAsRead={markAsRead}
              onMarkAllAsRead={markAllAsRead}
              onClearAll={clearAll}
            />
          </div>
        </div>
      )}

      {/* Settings Panel */}
      {showSettings && (
        <div className="absolute inset-0 z-50 bg-background animate-fade-in">
          <div className="h-full flex flex-col safe-area-top safe-area-bottom">
            {/* Settings Header */}
            <div className="flex-shrink-0 bg-primary text-primary-foreground px-4 py-3 flex items-center gap-3">
              <button
                onClick={() => setShowSettings(false)}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <span className="text-lg">→</span>
              </button>
              <h1 className="font-bold">{L("الإعدادات")}</h1>
            </div>
            
            <div className="flex-1 overflow-auto">
              <SettingsPanel
                config={config}
                selectedGroup={selectedGroup}
                onGroupChange={setSelectedGroup}
                onUpdate={updateConfig}
                isInline={true}
                defaultOvertimeHours={defaultHours}
                onDefaultOvertimeHoursChange={setDefaultHours}
                onHoursSystemChange={(h) => updatePaySettings({ hoursSystem: h })}
                reminder={reminder}
                workLogs={workLogs}
                onRestoreWorkLogs={replaceLogs}
                onReminderChange={updateReminder}
                hijriPrimary={hijriPrimary}
                onHijriPrimaryChange={setHijriPrimary}
                showSchoolHolidays={showSchoolHolidays}
                onShowSchoolHolidaysChange={setShowSchoolHolidays}
                showLegendBar={showLegendBar}
                onShowLegendBarChange={setShowLegendBar}
                notificationSettings={notificationSettings}
                onNotificationSettingsChange={setNotificationSettings}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showAddEvent && selectedDate && (
        <AddEventPanel
          selectedDate={selectedDate}
          onAdd={addEvent}
          onClose={() => {
            setShowAddEvent(false);
            setSelectedDate(null);
          }}
        />
      )}

      {/* Day detail bottom sheet */}
      <DayDetailSheet
        open={showDayDetail}
        onClose={() => setShowDayDetail(false)}
        date={selectedDate}
        shiftType={selectedDate ? getShiftForDate(selectedDate, selectedGroup, config) : null}
        events={selectedDate ? allEvents.filter((e) => isSameDay(_parseISO(e.date), selectedDate)) : []}
        overtimeHours={selectedDate && (workLogs[dateKey(selectedDate)]?.overtimeHours ?? 0) > 0 ? workLogs[dateKey(selectedDate)].overtimeHours : null}
        shortHours={selectedDate ? workLogs[dateKey(selectedDate)]?.shortHours ?? null : null}
        onSetShortfall={(h) => selectedDate && setShortfall(dateKey(selectedDate), h)}
        onClearShortfall={() => selectedDate && clearShortfall(dateKey(selectedDate))}
        defaultOvertimeHours={defaultHours}
        leaveCode={selectedDate ? leaves[dateKey(selectedDate)] ?? null : null}
        onSetLeave={(code) => {
          if (!selectedDate) return;
          const k = dateKey(selectedDate);
          events.filter((e) => e.type === 'vacation' && e.date.slice(0, 10) === k).forEach((e) => removeEvent(e.id));
          if (code) addEvent({ title: leaveTitle(code), date: k, type: 'vacation' });
        }}
        shiftOverride={selectedDate ? config.overrides?.[dateKey(selectedDate)] ?? null : null}
        onSetShiftOverride={(o) => {
          if (!selectedDate) return;
          const k = dateKey(selectedDate);
          const next = { ...(config.overrides ?? {}) };
          if (o) next[k] = o; else delete next[k];
          updateConfig({ overrides: next });
        }}
        onSetOvertime={(h) => selectedDate && setOvertime(dateKey(selectedDate), h)}
        onClearOvertime={() => selectedDate && clearOvertime(dateKey(selectedDate))}
        overtimeDetails={selectedDate ? workLogs[dateKey(selectedDate)] ?? null : null}
        onSetDetails={(p) => selectedDate && setDetails(dateKey(selectedDate), p)}
        dayTypes={paySettings.dayTypes}
        overtimeKindId={selectedDate ? workLogs[dateKey(selectedDate)]?.kindId ?? null : null}
        onSetOvertimeKind={(k) => {
          if (!selectedDate) return;
          const cur = workLogs[dateKey(selectedDate)];
          if (cur) setOvertime(dateKey(selectedDate), cur.overtimeHours, k);
        }}
      />
    </div>
  );

  return showPhoneFrame ? (
    <PhoneFrame>
      {content}
    </PhoneFrame>
  ) : (
    <div className="h-screen">
      {content}
    </div>
  );
};

export default Index;
