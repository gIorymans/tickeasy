import 'package:flutter/material.dart';

import 'checker_tokens.dart';

/// Builds the app's fixed light preparation and dark gate themes.
ThemeData checkerTheme({bool scan = false}) {
  const tokens = CheckerTokens();
  final c = tokens.colors;
  final t = tokens.typography;
  final s = tokens.spacing;
  final foreground = scan ? c.onInk : c.ink;
  final background = scan ? c.ink : c.neutral;
  final transparent = c.ink.withValues(alpha: 0);
  final shape = RoundedRectangleBorder(
    borderRadius: BorderRadius.circular(tokens.rounded.sm),
  );
  final outline = OutlineInputBorder(
    borderRadius: BorderRadius.circular(tokens.rounded.sm),
    borderSide: BorderSide(color: c.borderStrong),
  );
  final button = ButtonStyle(
    minimumSize: WidgetStatePropertyAll(Size(s.tapGate, s.tapGate)),
    padding: WidgetStatePropertyAll(
      EdgeInsets.symmetric(
        horizontal: tokens.components.buttonPrimary.padding ?? s.lg,
        vertical: s.md,
      ),
    ),
    shape: WidgetStatePropertyAll(shape),
    textStyle: WidgetStatePropertyAll(t.labelLg),
    elevation: const WidgetStatePropertyAll(0),
    overlayColor: WidgetStatePropertyAll(transparent),
    enableFeedback: false,
  );
  return ThemeData(
    useMaterial3: false,
    brightness: scan ? Brightness.dark : Brightness.light,
    fontFamily: 'Plus Jakarta Sans',
    scaffoldBackgroundColor: background,
    canvasColor: background,
    primaryColor: c.primary,
    disabledColor: c.border,
    splashFactory: NoSplash.splashFactory,
    splashColor: transparent,
    highlightColor: transparent,
    hoverColor: transparent,
    colorScheme: ColorScheme(
      brightness: scan ? Brightness.dark : Brightness.light,
      primary: c.primary,
      onPrimary: c.onPrimary,
      secondary: c.ink,
      onSecondary: c.onInk,
      error: c.danger,
      onError: c.onInk,
      surface: scan ? c.ink : c.surface,
      onSurface: foreground,
      outline: c.border,
    ),
    extensions: const [tokens],
    textTheme: TextTheme(
      headlineLarge: t.headlineLg.copyWith(color: foreground),
      headlineMedium: t.headlineMd.copyWith(color: foreground),
      headlineSmall: t.headlineSm.copyWith(color: foreground),
      bodyLarge: t.bodyMd.copyWith(color: foreground),
      bodyMedium: t.bodySm.copyWith(color: foreground),
      bodySmall: t.bodySm.copyWith(color: foreground),
      titleLarge: t.headlineSm.copyWith(color: foreground),
      titleMedium: t.labelLg.copyWith(color: foreground),
      titleSmall: t.labelMd.copyWith(color: foreground),
      labelLarge: t.labelLg.copyWith(color: foreground),
      labelMedium: t.labelMd.copyWith(color: foreground),
      labelSmall: t.labelSm.copyWith(color: foreground),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: background,
      foregroundColor: foreground,
      elevation: 0,
      toolbarHeight: s.topBar,
      titleTextStyle: t.headlineMd.copyWith(color: foreground),
      iconTheme: IconThemeData(color: foreground, size: s.xl),
    ),
    iconTheme: IconThemeData(color: foreground, size: s.xl),
    dividerTheme: DividerThemeData(
      color: c.border,
      thickness: tokens.components.divider.height,
      space: tokens.components.divider.height,
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: button.copyWith(
        backgroundColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.disabled)) return c.border;
          if (states.contains(WidgetState.pressed)) return c.primaryPressed;
          return c.primary;
        }),
        foregroundColor: WidgetStateProperty.resolveWith(
          (states) =>
              states.contains(WidgetState.disabled) ? c.inkMuted : c.onPrimary,
        ),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: button.copyWith(
        foregroundColor: WidgetStatePropertyAll(foreground),
        backgroundColor: WidgetStatePropertyAll(scan ? c.ink : c.surface),
        side: WidgetStatePropertyAll(BorderSide(color: foreground)),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: button.copyWith(
        foregroundColor: WidgetStatePropertyAll(foreground),
        textStyle: WidgetStatePropertyAll(
          t.labelMd.copyWith(decoration: TextDecoration.underline),
        ),
        minimumSize: WidgetStatePropertyAll(Size(s.tapMin, s.tapMin)),
        padding: WidgetStatePropertyAll(EdgeInsets.all(s.sm)),
      ),
    ),
    iconButtonTheme: IconButtonThemeData(
      style: ButtonStyle(
        minimumSize: WidgetStatePropertyAll(Size(s.tapMin, s.tapMin)),
        foregroundColor: WidgetStatePropertyAll(foreground),
        overlayColor: WidgetStatePropertyAll(transparent),
        enableFeedback: false,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: c.surface,
      contentPadding: EdgeInsets.all(s.md),
      constraints: BoxConstraints(minHeight: s.tapGate),
      border: outline,
      enabledBorder: outline,
      focusedBorder: outline.copyWith(borderSide: BorderSide(color: c.ink)),
      errorBorder: outline.copyWith(borderSide: BorderSide(color: c.danger)),
      focusedErrorBorder: outline.copyWith(
        borderSide: BorderSide(color: c.danger),
      ),
      errorStyle: t.bodySm.copyWith(color: c.danger),
      errorMaxLines: 3,
      hintStyle: t.bodyMd.copyWith(color: c.inkSubtle),
      labelStyle: t.bodyMd.copyWith(color: c.inkSubtle),
    ),
    textSelectionTheme: TextSelectionThemeData(
      cursorColor: c.ink,
      selectionColor: c.border,
      selectionHandleColor: c.ink,
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: c.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(tokens.rounded.md),
        ),
      ),
    ),
  );
}
