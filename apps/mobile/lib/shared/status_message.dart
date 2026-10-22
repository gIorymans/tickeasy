import 'package:flutter/material.dart';

import '../core/theme/checker_tokens.dart';

/// A readable, inline state with an optional next action; never a toast/dialog.
class StatusMessage extends StatelessWidget {
  const StatusMessage({
    super.key,
    required this.message,
    this.actionLabel,
    this.onAction,
    this.error = false,
  });
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;
  final bool error;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final label = actionLabel;
    return Padding(
      padding: EdgeInsets.all(tokens.spacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Semantics(
            liveRegion: error,
            child: Text(
              message,
              style: tokens.typography.bodyMd.copyWith(
                color: error ? tokens.colors.danger : null,
              ),
            ),
          ),
          if (label != null) ...[
            SizedBox(height: tokens.spacing.md),
            TextButton(onPressed: onAction, child: Text(label)),
          ],
        ],
      ),
    );
  }
}
