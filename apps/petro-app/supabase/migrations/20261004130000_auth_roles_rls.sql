-- ⚠️ للقاعدة الجديدة (تطبيقا Android/iOS) فقط — mhdpuqhfrwollagdqvrp.
-- ⚠️ لا تُطبَّق أبداً على قاعدة الويب القديمة (kjranqrbbcnfubctlwzb): تحذف سياسات «Anyone» التي يعتمد عليها الويب.
--
-- الهوية: Sign in with Apple / Google عبر Supabase Auth (بلا دخول مجهول).
-- القرار التصميمي: عمود device_id الموجود في الجداول يصبح = auth.uid()::text
-- (يضبطه التطبيق عند الدخول)، فتبقى كل استعلامات التطبيق كما هي وتُفرض الملكية بالـ RLS.

-- ============ الأدوار ============
CREATE TYPE public.app_role AS ENUM ('admin', 'captain', 'moderator');

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  provider TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- field_id = NULL يعني كل الملاعب
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  field_id UUID REFERENCES public.football_fields(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (user_id, role, field_id)
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = _role);
$$;

-- كابتن الملعب (أو أدمن): يستطيع إدارة تجمّعات ملعب معيّن
CREATE OR REPLACE FUNCTION public.is_captain_of(_field_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND (role = 'admin' OR (role = 'captain' AND (field_id IS NULL OR field_id = _field_id)))
  );
$$;

CREATE OR REPLACE FUNCTION public.is_captain_of_gathering(_gathering_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_captain_of(g.field_id) FROM public.football_gatherings g WHERE g.id = _gathering_id;
$$;

-- إنشاء الملف الشخصي تلقائياً عند أول دخول
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url, provider)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_app_meta_data->>'provider'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE POLICY "profiles read" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles update own" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
-- لا إنشاء/حذف من العميل (المشغّل يُنشئ) ؛ الأدوار: القراءة لصاحبها والأدمن، والكتابة للأدمن فقط
CREATE POLICY "roles read own" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role('admin'));
CREATE POLICY "roles admin write" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role('admin')) WITH CHECK (public.has_role('admin'));

-- ============ إزالة كل سياسات «Anyone» ============
DO $$
DECLARE p RECORD;
BEGIN
  FOR p IN SELECT schemaname, tablename, policyname FROM pg_policies
           WHERE schemaname = 'public' AND policyname LIKE 'Anyone%' LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
  END LOOP;
END $$;

-- ============ إعدادات عامة: قراءة للجميع (حتى قبل الدخول)، كتابة للأدمن ============
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['public_holidays','salary_dates','shift_settings','app_settings','banned_words'] LOOP
    EXECUTE format('CREATE POLICY "config read" ON public.%I FOR SELECT TO anon, authenticated USING (true)', t);
    EXECUTE format('CREATE POLICY "config admin write" ON public.%I FOR ALL TO authenticated USING (public.has_role(''admin'')) WITH CHECK (public.has_role(''admin''))', t);
  END LOOP;
END $$;

-- ============ الكورة ============
-- ملاعب وإعدادات: قراءة للمسجّلين، كتابة للأدمن
CREATE POLICY "fields read" ON public.football_fields FOR SELECT TO authenticated USING (true);
CREATE POLICY "fields admin write" ON public.football_fields FOR ALL TO authenticated
  USING (public.has_role('admin')) WITH CHECK (public.has_role('admin'));
CREATE POLICY "fsettings read" ON public.football_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "fsettings admin write" ON public.football_settings FOR ALL TO authenticated
  USING (public.has_role('admin')) WITH CHECK (public.has_role('admin'));
CREATE POLICY "sched admin" ON public.scheduled_football_notifications FOR ALL TO authenticated
  USING (public.has_role('admin')) WITH CHECK (public.has_role('admin'));

-- تجمّعات: يقرأها الكل، ينشئها/يعدّلها كابتن الملعب أو الأدمن
CREATE POLICY "gatherings read" ON public.football_gatherings FOR SELECT TO authenticated USING (true);
CREATE POLICY "gatherings captain insert" ON public.football_gatherings FOR INSERT TO authenticated
  WITH CHECK (public.is_captain_of(field_id));
CREATE POLICY "gatherings captain update" ON public.football_gatherings FOR UPDATE TO authenticated
  USING (public.is_captain_of(field_id)) WITH CHECK (public.is_captain_of(field_id));

-- تسجيل اللاعبين والاشتراكات: كل لاعب يكتب صفّه فقط (device_id = هويته)
CREATE POLICY "reg read" ON public.football_registrations FOR SELECT TO authenticated USING (true);
CREATE POLICY "reg own insert" ON public.football_registrations FOR INSERT TO authenticated
  WITH CHECK (device_id = auth.uid()::text);
CREATE POLICY "reg own delete" ON public.football_registrations FOR DELETE TO authenticated
  USING (device_id = auth.uid()::text);

CREATE POLICY "fsub read" ON public.football_subscriptions FOR SELECT TO authenticated USING (true);
CREATE POLICY "fsub own insert" ON public.football_subscriptions FOR INSERT TO authenticated
  WITH CHECK (device_id = auth.uid()::text);
CREATE POLICY "fsub own update" ON public.football_subscriptions FOR UPDATE TO authenticated
  USING (device_id = auth.uid()::text) WITH CHECK (device_id = auth.uid()::text);
CREATE POLICY "fsub own delete" ON public.football_subscriptions FOR DELETE TO authenticated
  USING (device_id = auth.uid()::text);

-- نداء التجمّع: الإنشاء للكابتن فقط (باسم هويته)، والردود لصاحبها
CREATE POLICY "calls read" ON public.football_calls FOR SELECT TO authenticated USING (true);
CREATE POLICY "calls captain insert" ON public.football_calls FOR INSERT TO authenticated
  WITH CHECK (captain_device_id = auth.uid()::text AND public.is_captain_of_gathering(gathering_id));

CREATE POLICY "arrivals read" ON public.football_arrivals FOR SELECT TO authenticated USING (true);
CREATE POLICY "arrivals own insert" ON public.football_arrivals FOR INSERT TO authenticated
  WITH CHECK (device_id = auth.uid()::text);
CREATE POLICY "arrivals own update" ON public.football_arrivals FOR UPDATE TO authenticated
  USING (device_id = auth.uid()::text) WITH CHECK (device_id = auth.uid()::text);

-- ============ رموز الإشعارات: لا يقرأها أحد غير صاحبها (كانت مقروءة للجميع!) ============
CREATE POLICY "push own select" ON public.push_subscriptions FOR SELECT TO authenticated
  USING (device_id = auth.uid()::text);
CREATE POLICY "push own insert" ON public.push_subscriptions FOR INSERT TO authenticated
  WITH CHECK (device_id = auth.uid()::text);
CREATE POLICY "push own update" ON public.push_subscriptions FOR UPDATE TO authenticated
  USING (device_id = auth.uid()::text) WITH CHECK (device_id = auth.uid()::text);
CREATE POLICY "push own delete" ON public.push_subscriptions FOR DELETE TO authenticated
  USING (device_id = auth.uid()::text);

-- ============ الدردشة (سوالف): مخفية الآن، لكنها مؤمّنة ============
ALTER TABLE public.chat_messages ADD COLUMN user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE POLICY "chat read" ON public.chat_messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "chat own insert" ON public.chat_messages FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "chat mod delete" ON public.chat_messages FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.has_role('moderator') OR public.has_role('admin'));
