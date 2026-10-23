import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/theme/checker_tokens.dart';
import '../l10n/app_localizations.dart';

/// A toolbar that grows for wrapped titles at system text scales up to 2.0.
class CheckerAppBar extends StatelessWidget implements PreferredSizeWidget {
  const CheckerAppBar._(this.title, this.height, this.hasBack, this.actions);

  /// Measures the localized title using the current device's actual text scaler.
  factory CheckerAppBar.forContext(
    BuildContext context,
    String title, {
    bool hasBack = true,
    List<Widget>? actions,
  }) {
    final tokens = CheckerTokens.of(context);
    final text =
        TextPainter(
          text: TextSpan(text: title, style: tokens.typography.headlineMd),
          textDirection: Directionality.of(context),
          textScaler: MediaQuery.textScalerOf(context),
        )..layout(
          maxWidth:
              MediaQuery.sizeOf(context).width -
              tokens.spacing.lg * 2 -
              (hasBack ? tokens.spacing.tapMin : 0) -
              (actions?.length ?? 0) * tokens.spacing.tapMin,
        );
    final height = math.max(
      tokens.spacing.topBar,
      text.height + tokens.spacing.lg * 2,
    );
    text.dispose();
    return CheckerAppBar._(title, height, hasBack, actions);
  }

  final String title;
  final double height;
  final bool hasBack;
  final List<Widget>? actions;

  @override
  Size get preferredSize => Size.fromHeight(height);

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    return AppBar(
      title: Text(
        title,
        maxLines: 3,
        softWrap: true,
        overflow: TextOverflow.visible,
        textScaler: MediaQuery.textScalerOf(context),
      ),
      centerTitle: false,
      titleSpacing: tokens.spacing.lg,
      toolbarHeight: height,
      leadingWidth: tokens.spacing.tapMin,
      automaticallyImplyLeading: false,
      leading: hasBack
          ? IconButton(
              tooltip: AppLocalizations.of(context).back,
              onPressed: () => Navigator.of(context).pop(),
              icon: const Icon(LucideIcons.arrowLeft),
            )
          : null,
      actions: actions,
    );
  }
}
