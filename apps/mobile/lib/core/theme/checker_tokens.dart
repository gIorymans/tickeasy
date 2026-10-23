import 'package:flutter/material.dart';

class CheckerColors {
  const CheckerColors();
  final Color primary = const Color(0xFFFFC629);
  final Color primaryPressed = const Color(0xFFE3A700);
  final Color onPrimary = const Color(0xFF16181D);
  final Color ink = const Color(0xFF16181D);
  final Color inkMuted = const Color(0xFF4A4F5A);
  final Color inkSubtle = const Color(0xFF676D7A);
  final Color onInk = const Color(0xFFFFFFFF);
  final Color onInkMuted = const Color(0xFFB9BEC8);
  final Color neutral = const Color(0xFFF4F5F7);
  final Color surface = const Color(0xFFFFFFFF);
  final Color border = const Color(0xFFE2E4E9);
  final Color borderStrong = const Color(0xFFB9BEC8);
  final Color success = const Color(0xFF157347);
  final Color successSurface = const Color(0xFFE5F3EA);
  final Color warning = const Color(0xFF9A5800);
  final Color warningSurface = const Color(0xFFFDF0E1);
  final Color danger = const Color(0xFFC42B1C);
  final Color dangerSurface = const Color(0xFFFCEAE8);
  final Color info = const Color(0xFF1E4FC2);
  final Color infoSurface = const Color(0xFFE8EEFC);
  final Color qrStep1 = const Color(0xFF16181D);
  final Color qrStep2 = const Color(0xFF1E4FC2);
  final Color qrStep3 = const Color(0xFF157347);
  final Color qrStep4 = const Color(0xFF8A3FD1);
}

class CheckerRounded {
  const CheckerRounded();
  final double none = 0;
  final double sm = 4;
  final double md = 8;
  final double full = 9999;
}

class CheckerSpacing {
  const CheckerSpacing();
  final double xs = 4;
  final double sm = 8;
  final double md = 12;
  final double lg = 16;
  final double xl = 24;
  final double twoXl = 32;
  final double threeXl = 48;
  final double marginMobile = 16;
  final double tapMin = 48;
  final double tapGate = 56;
  final double topBar = 64;
  final double bottomBar = 96;
  final double viewfinder = 260;
}

class CheckerTypography {
  const CheckerTypography();
  final TextStyle headlineLg = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 28,
    fontWeight: FontWeight.w700,
    height: 1.25,
    letterSpacing: -0.28,
  );
  final TextStyle headlineMd = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 22,
    fontWeight: FontWeight.w600,
    height: 1.3,
  );
  final TextStyle headlineSm = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 18,
    fontWeight: FontWeight.w600,
    height: 1.35,
  );
  final TextStyle bodyMd = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 16,
    fontWeight: FontWeight.w400,
    height: 1.5,
  );
  final TextStyle bodySm = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 14,
    fontWeight: FontWeight.w400,
    height: 1.5,
  );
  final TextStyle labelLg = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 17,
    fontWeight: FontWeight.w600,
    height: 1.25,
  );
  final TextStyle labelMd = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 14,
    fontWeight: FontWeight.w600,
    height: 1.3,
  );
  final TextStyle labelSm = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 13,
    fontWeight: FontWeight.w600,
    height: 1.3,
  );
  final TextStyle verdict = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 40,
    fontWeight: FontWeight.w700,
    height: 1.2,
    letterSpacing: -0.4,
  );
  final TextStyle verdictDetail = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 22,
    fontWeight: FontWeight.w600,
    height: 1.3,
    fontFeatures: [FontFeature.tabularFigures()],
  );
  final TextStyle figureLg = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 28,
    fontWeight: FontWeight.w700,
    height: 1.2,
    fontFeatures: [FontFeature.tabularFigures()],
  );
  final TextStyle stubDate = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 32,
    fontWeight: FontWeight.w700,
    height: 1,
    fontFeatures: [FontFeature.tabularFigures()],
  );
  final TextStyle stubMeta = const TextStyle(
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 18,
    fontWeight: FontWeight.w600,
    height: 1.2,
    letterSpacing: 0.18,
    fontFeatures: [FontFeature.tabularFigures()],
  );
  final TextStyle codeMd = const TextStyle(
    fontFamily: 'JetBrains Mono',
    fontSize: 15,
    fontWeight: FontWeight.w500,
    height: 1.4,
  );
}

class CheckerComponent {
  const CheckerComponent({
    this.backgroundColor,
    this.textColor,
    this.typography,
    this.rounded,
    this.padding,
    this.height,
    this.width,
    this.size,
  });
  final Color? backgroundColor;
  final Color? textColor;
  final TextStyle? typography;
  final double? rounded;
  final double? padding;
  final double? height;
  final double? width;
  final double? size;
}

class CheckerComponents {
  const CheckerComponents();
  CheckerComponent get page => CheckerComponent(
    backgroundColor: const CheckerColors().neutral,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().bodyMd,
  );
  CheckerComponent get pageScan => CheckerComponent(
    backgroundColor: const CheckerColors().ink,
    textColor: const CheckerColors().onInk,
    typography: const CheckerTypography().bodyMd,
  );
  CheckerComponent get buttonPrimary => CheckerComponent(
    backgroundColor: const CheckerColors().primary,
    textColor: const CheckerColors().onPrimary,
    typography: const CheckerTypography().labelLg,
    rounded: const CheckerRounded().sm,
    padding: 20,
    height: 56,
  );
  CheckerComponent get buttonPrimaryPressed =>
      CheckerComponent(backgroundColor: const CheckerColors().primaryPressed);
  CheckerComponent get buttonPrimaryDisabled => CheckerComponent(
    backgroundColor: const CheckerColors().border,
    textColor: const CheckerColors().inkMuted,
  );
  CheckerComponent get buttonSecondary => CheckerComponent(
    backgroundColor: const CheckerColors().surface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().labelLg,
    rounded: const CheckerRounded().sm,
    padding: 20,
    height: 56,
  );
  CheckerComponent get buttonOnInk => CheckerComponent(
    backgroundColor: const CheckerColors().ink,
    textColor: const CheckerColors().onInk,
    typography: const CheckerTypography().labelLg,
    rounded: const CheckerRounded().sm,
    padding: 20,
    height: 56,
  );
  CheckerComponent get buttonTertiary => CheckerComponent(
    backgroundColor: const CheckerColors().surface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().labelMd,
    padding: 8,
    height: 48,
  );
  CheckerComponent get scanTopBar => CheckerComponent(
    backgroundColor: const CheckerColors().ink,
    textColor: const CheckerColors().onInk,
    typography: const CheckerTypography().stubMeta,
    height: 64,
    padding: 16,
  );
  CheckerComponent get scanTopBarMeta => CheckerComponent(
    backgroundColor: const CheckerColors().ink,
    textColor: const CheckerColors().onInkMuted,
    typography: const CheckerTypography().bodySm,
  );
  CheckerComponent get checkinCounter => CheckerComponent(
    backgroundColor: const CheckerColors().ink,
    textColor: const CheckerColors().onInk,
    typography: const CheckerTypography().figureLg,
  );
  CheckerComponent get networkChipOnline => CheckerComponent(
    backgroundColor: const CheckerColors().ink,
    textColor: const CheckerColors().onInkMuted,
    typography: const CheckerTypography().labelSm,
    rounded: const CheckerRounded().sm,
    padding: 6,
  );
  CheckerComponent get networkChipOffline => CheckerComponent(
    backgroundColor: const CheckerColors().warningSurface,
    textColor: const CheckerColors().warning,
    typography: const CheckerTypography().labelSm,
    rounded: const CheckerRounded().sm,
    padding: 6,
  );
  CheckerComponent get networkChipSyncing => CheckerComponent(
    backgroundColor: const CheckerColors().infoSurface,
    textColor: const CheckerColors().info,
    typography: const CheckerTypography().labelSm,
    rounded: const CheckerRounded().sm,
    padding: 6,
  );
  CheckerComponent get viewfinder => CheckerComponent(
    backgroundColor: const CheckerColors().ink,
    textColor: const CheckerColors().onInk,
    rounded: const CheckerRounded().none,
    size: 260,
  );
  CheckerComponent get frameHint => CheckerComponent(
    backgroundColor: const CheckerColors().surface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().labelMd,
    rounded: const CheckerRounded().sm,
    padding: 8,
    height: 40,
  );
  CheckerComponent get frameHintStep1 => CheckerComponent(
    backgroundColor: const CheckerColors().qrStep1,
    size: 24,
  );
  CheckerComponent get frameHintStep2 => CheckerComponent(
    backgroundColor: const CheckerColors().qrStep2,
    size: 24,
  );
  CheckerComponent get frameHintStep3 => CheckerComponent(
    backgroundColor: const CheckerColors().qrStep3,
    size: 24,
  );
  CheckerComponent get frameHintStep4 => CheckerComponent(
    backgroundColor: const CheckerColors().qrStep4,
    size: 24,
  );
  CheckerComponent get verdictAccept => CheckerComponent(
    backgroundColor: const CheckerColors().success,
    textColor: const CheckerColors().onInk,
    typography: const CheckerTypography().verdict,
    padding: 24,
  );
  CheckerComponent get verdictStop => CheckerComponent(
    backgroundColor: const CheckerColors().danger,
    textColor: const CheckerColors().onInk,
    typography: const CheckerTypography().verdict,
    padding: 24,
  );
  CheckerComponent get verdictRedirect => CheckerComponent(
    backgroundColor: const CheckerColors().info,
    textColor: const CheckerColors().onInk,
    typography: const CheckerTypography().verdict,
    padding: 24,
  );
  CheckerComponent get verdictChecking => CheckerComponent(
    backgroundColor: const CheckerColors().ink,
    textColor: const CheckerColors().onInk,
    typography: const CheckerTypography().headlineMd,
    padding: 24,
  );
  CheckerComponent get verdictDetail => CheckerComponent(
    textColor: const CheckerColors().onInk,
    typography: const CheckerTypography().verdictDetail,
  );
  CheckerComponent get buttonOnVerdict => CheckerComponent(
    backgroundColor: const CheckerColors().surface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().labelLg,
    rounded: const CheckerRounded().sm,
    padding: 20,
    height: 56,
  );
  CheckerComponent get dateStub => CheckerComponent(
    backgroundColor: const CheckerColors().primary,
    textColor: const CheckerColors().onPrimary,
    typography: const CheckerTypography().stubDate,
    rounded: const CheckerRounded().sm,
    width: 64,
  );
  CheckerComponent get eventRow => CheckerComponent(
    backgroundColor: const CheckerColors().surface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().headlineSm,
    padding: 16,
  );
  CheckerComponent get eventMeta => CheckerComponent(
    backgroundColor: const CheckerColors().surface,
    textColor: const CheckerColors().inkSubtle,
    typography: const CheckerTypography().bodySm,
  );
  CheckerComponent get sessionRow => CheckerComponent(
    backgroundColor: const CheckerColors().surface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().stubMeta,
    rounded: const CheckerRounded().sm,
    padding: 16,
  );
  CheckerComponent get sessionRowSelected => CheckerComponent(
    backgroundColor: const CheckerColors().ink,
    textColor: const CheckerColors().onInk,
  );
  CheckerComponent get downloadProgress => CheckerComponent(
    backgroundColor: const CheckerColors().borderStrong,
    height: 6,
  );
  CheckerComponent get downloadProgressFill =>
      CheckerComponent(backgroundColor: const CheckerColors().ink, height: 6);
  CheckerComponent get inputField => CheckerComponent(
    backgroundColor: const CheckerColors().surface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().bodyMd,
    rounded: const CheckerRounded().sm,
    padding: 12,
    height: 56,
  );
  CheckerComponent get inputHelperError => CheckerComponent(
    backgroundColor: const CheckerColors().surface,
    textColor: const CheckerColors().danger,
    typography: const CheckerTypography().bodySm,
  );
  CheckerComponent get lookupTicketRow => CheckerComponent(
    backgroundColor: const CheckerColors().surface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().labelLg,
    padding: 16,
  );
  CheckerComponent get lookupTicketRowSelected => CheckerComponent(
    backgroundColor: const CheckerColors().ink,
    textColor: const CheckerColors().onInk,
  );
  CheckerComponent get statusTagValid => CheckerComponent(
    backgroundColor: const CheckerColors().successSurface,
    textColor: const CheckerColors().success,
    typography: const CheckerTypography().labelSm,
    rounded: const CheckerRounded().sm,
    padding: 6,
  );
  CheckerComponent get statusTagUsed => CheckerComponent(
    backgroundColor: const CheckerColors().neutral,
    textColor: const CheckerColors().inkMuted,
    typography: const CheckerTypography().labelSm,
    rounded: const CheckerRounded().sm,
    padding: 6,
  );
  CheckerComponent get statusTagRejected => CheckerComponent(
    backgroundColor: const CheckerColors().dangerSurface,
    textColor: const CheckerColors().danger,
    typography: const CheckerTypography().labelSm,
    rounded: const CheckerRounded().sm,
    padding: 6,
  );
  CheckerComponent get noticeOffline => CheckerComponent(
    backgroundColor: const CheckerColors().warningSurface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().bodySm,
    padding: 16,
  );
  CheckerComponent get noticeWindow => CheckerComponent(
    backgroundColor: const CheckerColors().infoSurface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().bodySm,
    padding: 16,
  );
  CheckerComponent get noticeRevoked => CheckerComponent(
    backgroundColor: const CheckerColors().dangerSurface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().bodyMd,
    padding: 16,
  );
  CheckerComponent get syncRow => CheckerComponent(
    backgroundColor: const CheckerColors().surface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().bodySm,
    padding: 16,
  );
  CheckerComponent get syncRowRejected => CheckerComponent(
    backgroundColor: const CheckerColors().warningSurface,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().bodySm,
    padding: 16,
  );
  CheckerComponent get bottomSheet => CheckerComponent(
    backgroundColor: const CheckerColors().surface,
    textColor: const CheckerColors().ink,
    rounded: const CheckerRounded().md,
    padding: 16,
  );
  CheckerComponent get divider => CheckerComponent(
    backgroundColor: const CheckerColors().border,
    height: 1,
  );
  CheckerComponent get ticketCode => CheckerComponent(
    backgroundColor: const CheckerColors().neutral,
    textColor: const CheckerColors().ink,
    typography: const CheckerTypography().codeMd,
    rounded: const CheckerRounded().sm,
    padding: 8,
  );
}

/// Design tokens copied one-to-one from CHECKER_DESIGN.md front matter.
@immutable
class CheckerTokens extends ThemeExtension<CheckerTokens> {
  const CheckerTokens();
  final colors = const CheckerColors();
  final typography = const CheckerTypography();
  final rounded = const CheckerRounded();
  final spacing = const CheckerSpacing();
  final components = const CheckerComponents();

  /// Returns the tokens provided by the current app theme.
  static CheckerTokens of(BuildContext context) =>
      Theme.of(context).extension<CheckerTokens>() ?? const CheckerTokens();

  @override
  CheckerTokens copyWith() => this;
  @override
  CheckerTokens lerp(covariant CheckerTokens? other, double t) => this;
}
