import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/checker_tokens.dart';
import '../../l10n/app_localizations.dart';
import '../../l10n/failure_message.dart';
import 'auth_controller.dart';

class LoginScreen extends StatelessWidget {
  const LoginScreen({super.key, required this.controller});
  final AuthController controller;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    return Scaffold(
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            return SingleChildScrollView(
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              padding: EdgeInsets.all(tokens.spacing.marginMobile),
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  minHeight:
                      constraints.maxHeight - tokens.spacing.marginMobile * 2,
                ),
                child: IntrinsicHeight(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const LoginHeading(),
                      SizedBox(height: tokens.spacing.twoXl),
                      const Spacer(),
                      LoginForm(controller: controller),
                      SizedBox(height: tokens.spacing.xl),
                    ],
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

class LoginHeading extends StatelessWidget {
  const LoginHeading({super.key});

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(l.appName, style: tokens.typography.headlineMd),
        SizedBox(height: tokens.spacing.threeXl),
        Semantics(
          header: true,
          child: Text(l.loginTitle, style: tokens.typography.headlineLg),
        ),
        SizedBox(height: tokens.spacing.sm),
        Text(
          l.loginDescription,
          style: tokens.typography.bodyMd.copyWith(
            color: tokens.colors.inkMuted,
          ),
        ),
      ],
    );
  }
}

class LoginForm extends StatefulWidget {
  const LoginForm({super.key, required this.controller});
  final AuthController controller;

  @override
  State<LoginForm> createState() => _LoginFormState();
}

class _LoginFormState extends State<LoginForm> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _passwordFocus = FocusNode();
  bool _obscured = true;

  Future<void> _submit() async {
    if (widget.controller.submitting ||
        widget.controller.invalidating ||
        _form.currentState?.validate() != true) {
      return;
    }
    FocusScope.of(context).unfocus();
    final success = await widget.controller.login(_email.text, _password.text);
    if (!mounted) return;
    if (success) _password.clear();
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _passwordFocus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    return ListenableBuilder(
      listenable: widget.controller,
      builder: (context, _) {
        final busy =
            widget.controller.submitting || widget.controller.invalidating;
        final failure = widget.controller.failure;
        return AutofillGroup(
          child: Form(
            key: _form,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(l.email, style: tokens.typography.labelMd),
                SizedBox(height: tokens.spacing.sm),
                TextFormField(
                  controller: _email,
                  enabled: !busy,
                  keyboardType: TextInputType.emailAddress,
                  textInputAction: TextInputAction.next,
                  autofillHints: const [
                    AutofillHints.username,
                    AutofillHints.email,
                  ],
                  autocorrect: false,
                  enableSuggestions: false,
                  style: tokens.typography.bodyMd,
                  decoration: InputDecoration(
                    labelText: l.email,
                    floatingLabelBehavior: FloatingLabelBehavior.never,
                  ),
                  onFieldSubmitted: (_) => _passwordFocus.requestFocus(),
                  validator: (value) {
                    final email = value?.trim() ?? '';
                    if (email.isEmpty) return l.emailRequired;
                    if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
                        .hasMatch(email)) {
                      return l.emailInvalid;
                    }
                    return null;
                  },
                ),
                SizedBox(height: tokens.spacing.xl),
                Text(l.password, style: tokens.typography.labelMd),
                SizedBox(height: tokens.spacing.sm),
                TextFormField(
                  controller: _password,
                  focusNode: _passwordFocus,
                  enabled: !busy,
                  obscureText: _obscured,
                  autofillHints: const [AutofillHints.password],
                  autocorrect: false,
                  enableSuggestions: false,
                  textInputAction: TextInputAction.done,
                  style: tokens.typography.bodyMd,
                  decoration: InputDecoration(
                    labelText: l.password,
                    floatingLabelBehavior: FloatingLabelBehavior.never,
                    suffixIcon: IconButton(
                      tooltip: _obscured ? l.showPassword : l.hidePassword,
                      onPressed: busy
                          ? null
                          : () => setState(() => _obscured = !_obscured),
                      icon: Icon(
                        _obscured ? LucideIcons.eye : LucideIcons.eyeOff,
                      ),
                    ),
                  ),
                  onFieldSubmitted: (_) => _submit(),
                  validator: (value) => value == null || value.isEmpty
                      ? l.passwordRequired
                      : null,
                ),
                if (failure != null) ...[
                  SizedBox(height: tokens.spacing.lg),
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      failureMessage(l, failure),
                      style: tokens.typography.bodySm.copyWith(
                        color: tokens.colors.danger,
                      ),
                    ),
                  ),
                ],
                SizedBox(height: tokens.spacing.xl),
                ElevatedButton(
                  onPressed: busy ? null : _submit,
                  child: Text(
                    widget.controller.submitting ? l.loggingIn : l.loginTitle,
                    textAlign: TextAlign.center,
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}
