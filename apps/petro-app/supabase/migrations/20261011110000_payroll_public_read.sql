-- ⚠️ للقاعدة الجديدة فقط. التطبيق صار بلا حساب للموظفين: مواعيد الشركة معلومة عامة تُقرأ بلا دخول.
-- الكتابة تبقى للأدمن/مُدخِل البيانات فقط.
DROP POLICY "payroll read" ON public.payroll_calendar;
CREATE POLICY "payroll read" ON public.payroll_calendar FOR SELECT TO anon, authenticated USING (true);
