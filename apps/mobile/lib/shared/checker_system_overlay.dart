import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/theme/checker_tokens.dart';

/// Resets system bars when moving between the dark gate and light auth screens.
class CheckerSystemOverlay extends StatelessWidget {
  const CheckerSystemOverlay({
    super.key,
    required this.child,
    this.scan = false,
  });
  final Widget child;
  final bool scan;

  @override
  Widget build(BuildContext context) {
    final colors = CheckerTokens.of(context).colors;
    final background = scan ? colors.ink : colors.neutral;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle(
        statusBarColor: background,
        statusBarIconBrightness: scan ? Brightness.light : Brightness.dark,
        statusBarBrightness: scan ? Brightness.dark : Brightness.light,
        systemNavigationBarColor: background,
        systemNavigationBarIconBrightness: scan
            ? Brightness.light
            : Brightness.dark,
      ),
      child: child,
    );
  }
}
