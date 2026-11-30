// «الشبكة»: الأدوات الأربع المتشابهة خلف مدخل واحد، وكل واحدة بجملة تميّزها.
import 'package:flutter/material.dart';
import '../districts_admin.dart';
import '../ops_more.dart';
import '../shops_admin.dart';
import 'common.dart';
import 'follow.dart';
import 'network_admin.dart';

class NetworkHub extends StatelessWidget {
  const NetworkHub({super.key});

  @override
  Widget build(BuildContext context) {
    void go(Widget w) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
    return Scaffold(
      appBar: AppBar(title: const Text('إدارة الشبكة')),
      body: ListView(padding: const EdgeInsets.all(14), children: [
        InfoRow(icon: Icons.person_add_alt_1, title: 'المشرفون والمحلات', sub: 'أضف شخصاً جديداً وأرسل دعوته', onTap: () => go(const NetworkAdminScreen())),
        InfoRow(icon: Icons.hourglass_bottom, title: 'أُرسلت ولم ترتبط', sub: 'من توقف ولماذا ومتى تعود إليه', onTap: () => go(const FollowScreen())),
        InfoRow(icon: Icons.storefront_outlined, title: 'المحلات والشركاء', sub: 'محلات الخريطة: دعوتها واعتمادها ولوحاتها', onTap: () => go(const ShopsAdminScreen())),
        InfoRow(icon: Icons.handshake_outlined, title: 'الشركاء', sub: 'مال المشرفين: حصصهم وتسويتها', onTap: () => go(const PartnersAdminScreen())),
        InfoRow(icon: Icons.map_outlined, title: 'الأحياء والمحلات المسؤولة', sub: 'من المسؤول عن كل حرفة في كل حي', onTap: () => go(const DistrictsAdminScreen())),
      ]),
    );
  }
}
