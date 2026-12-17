import 'package:flutter/material.dart';
import 'ds.dart';

/// مبدّل الأقسام (.seg في البروتوتايب): شريط بيضاوي بقسمين أو أكثر، والمحتوى تحته.
class ShSegmented extends StatefulWidget {
  final List<String> labels;
  final List<WidgetBuilder> pages;
  const ShSegmented({super.key, required this.labels, required this.pages});
  @override
  State<ShSegmented> createState() => _ShSegmentedState();
}

class _ShSegmentedState extends State<ShSegmented> {
  int _i = 0;
  @override
  Widget build(BuildContext context) => Column(children: [
        Container(
          margin: const EdgeInsets.fromLTRB(12, 10, 12, 6),
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(color: const Color(0xFFE6E1D5), borderRadius: BorderRadius.circular(22)),
          child: Row(children: [
            for (var k = 0; k < widget.labels.length; k++)
              Expanded(
                child: GestureDetector(
                  key: Key('seg_$k'),
                  onTap: () => setState(() => _i = k),
                  child: Container(
                    height: 38,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: _i == k ? Ds.brand : Colors.transparent, borderRadius: BorderRadius.circular(18)),
                    child: Text(widget.labels[k], style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: _i == k ? Colors.white : Ds.ink)),
                  ),
                ),
              ),
          ]),
        ),
        Expanded(child: widget.pages[_i](context)),
      ]);
}
