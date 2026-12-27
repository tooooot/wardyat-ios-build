import 'package:flutter/material.dart';

/// شاشة انتظار واحدة بنفس شعار شاشة التحميل في الصفحة: نفس الحجم ونفس الموضع ونفس اللون،
/// فلا يقفز الشعار ولا يومض بين شاشة التحميل والتطبيق.
class BrandSplash extends StatelessWidget {
  const BrandSplash({super.key, this.message});
  final String? message;

  @override
  Widget build(BuildContext context) {
    final w = MediaQuery.sizeOf(context).width;
    final logo = (w * 0.38).clamp(0.0, 220.0);
    return Scaffold(
      backgroundColor: const Color(0xFF233D7B),
      body: Stack(children: [
        Center(
          child: ClipRRect(
            borderRadius: BorderRadius.circular(logo * 0.22),
            child: Image.asset('assets/brand/logo.png', key: const Key('splash_logo'), width: logo, height: logo, filterQuality: FilterQuality.medium),
          ),
        ),
        if (message != null)
          Positioned(
            left: 0, right: 0, top: MediaQuery.sizeOf(context).height / 2 + logo / 2 + 28,
            child: Text(message!, key: const Key('splash_msg'), textAlign: TextAlign.center, style: const TextStyle(color: Colors.white70, fontSize: 15)),
          ),
      ]),
    );
  }
}
