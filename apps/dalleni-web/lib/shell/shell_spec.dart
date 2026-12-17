/// هيكل التبويبات الجديد لكل دور، منقول حرفياً من نموذج البروتوتايب (دالة TB).
/// ملف نقي بلا واجهة: يُختبر وحده، وتبني عليه الشاشة المضيفة AppShell.
class ShellTab {
  final String id;
  final String label;
  final String icon; // اسم رمز مادي بلا تبعية على Flutter هنا
  const ShellTab(this.id, this.label, this.icon);
}

const _orders = ShellTab('trip', 'الطلبات', 'work');
const _msg = ShellTab('msg', 'الرسائل', 'chat');
const _fin = ShellTab('fin', 'المالية', 'payments');
const _team = ShellTab('team', 'فريقي', 'groups');
const _prof = ShellTab('prof', 'ملفي', 'person');

/// الأدوار: cust عميل، tech فني، shop محل، sup مشرف حي، own مالك، est مؤسسة
const shellRoles = ['cust', 'tech', 'shop', 'sup', 'own', 'est'];

List<ShellTab> shellTabs(String role) => switch (role) {
      'sup' => [_orders, _msg, const ShellTab('hub', 'فريقي', 'groups'), _prof],
      'own' => [_orders, _fin, _msg, const ShellTab('hub', 'الشبكة', 'hub'), _prof],
      'cust' => [const ShellTab('home', 'الرئيسية', 'map'), const ShellTab('req', 'طلباتي', 'work'), _msg, _prof],
      'est' => [const ShellTab('req', 'الطلبات', 'work'), const ShellTab('team', 'عمالي', 'groups'), _msg, _prof],
      'shop' => [_orders, _fin, _msg, _team, _prof],
      _ => [const ShellTab('home', 'الرئيسية', 'map'), const ShellTab('ord', 'الطلبات', 'work'), _fin, _msg, _team, _prof],
    };

/// يحدّد دور الغلاف الجديد من حالة الجلسة (نفس ترتيب الأولوية في main.dart القديم).
String shellRoleOf({required bool shop, required bool est, required bool staff, String staffRole = '', required bool worker}) {
  if (shop) return 'shop';
  if (est) return 'est';
  if (staff) return staffRole == 'owner' ? 'own' : 'sup';
  return worker ? 'tech' : 'cust';
}

/// هل يضيف الغلاف شريط عنوان موحّداً (كحرّ «حسابي» و«المالية»)؟ للتبويبات التي لا تحمل صفحتها شريطها.
/// الخرائط (الرئيسية) تبقى بلا شريط، والصفحات ذات الشريط الخاص لا يتكرر عليها.
bool shellNeedsBar(String role, String tabId) => switch (tabId) {
      'msg' || 'ord' || 'req' || 'trip' => true,
      'prof' => role == 'cust' || role == 'tech',
      'fin' => role == 'tech',
      'team' => role == 'shop' || role == 'tech',
      'home' => true,
      'hub' => role == 'sup',
      _ => false,
    };

/// عنوان الشريط: «اسم التبويب · الدور» كما في البروتوتايب (الفني بلا لاحقة)
String shellTitle(String role, String label) {
  const names = {'cust': 'عميل', 'shop': 'محل', 'sup': 'مشرف', 'own': 'مالك', 'est': 'مؤسسة'};
  final n = names[role];
  return n == null ? label : '$label · $n';
}
