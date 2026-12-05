import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'app.dart';

/// Boots the portrait-only gate app.
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  runApp(const ScannerApp());
}
