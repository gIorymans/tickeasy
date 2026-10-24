import 'dart:async';
import 'dart:math' as math;

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:vibration/vibration.dart';

import 'scan_logic.dart';

/// Distinct sound and vibration per gate action (CHECKER_DESIGN Sound &
/// Haptics). Tones are synthesised once and played on the media stream.
class GateFeedback {
  GateFeedback();

  final _player = AudioPlayer();
  late final Map<VerdictGroup, Uint8List> _tones = {
    VerdictGroup.admit: _wav([(880, 120)]),
    VerdictGroup.stop: _wav([(220, 180), (0, 80), (220, 180)]),
    VerdictGroup.redirect: _wav([(520, 100), (0, 80), (520, 100)]),
  };

  Future<void> play(VerdictGroup group) async {
    await Future.wait([_vibrate(group), _sound(group)]);
  }

  Future<void> _sound(VerdictGroup group) async {
    final tone = _tones[group];
    if (tone == null) return;
    try {
      await _player.stop();
      await _player.play(BytesSource(tone, mimeType: 'audio/wav'));
    } on Exception catch (error) {
      debugPrint('Gate sound unavailable: ${error.runtimeType}');
    }
  }

  Future<void> _vibrate(VerdictGroup group) async {
    try {
      switch (group) {
        case VerdictGroup.admit:
          await Vibration.vibrate(duration: 60, amplitude: 96);
        case VerdictGroup.stop:
          await Vibration.vibrate(duration: 400, amplitude: 255);
        case VerdictGroup.redirect:
          await Vibration.vibrate(pattern: [0, 70, 90, 70]);
      }
    } on Exception catch (error) {
      debugPrint('Gate vibration unavailable: ${error.runtimeType}');
    }
  }

  void dispose() => unawaited(_player.dispose());

  /// 16-bit mono PCM WAV of (frequency Hz, duration ms) segments; 0 Hz is
  /// silence. Each tone fades in/out over 5 ms to avoid clicks.
  static Uint8List _wav(List<(int, int)> segments) {
    const rate = 22050;
    final samples = <int>[];
    for (final (frequency, ms) in segments) {
      final count = rate * ms ~/ 1000;
      const fade = rate * 5 ~/ 1000;
      for (var i = 0; i < count; i++) {
        final envelope = math.min(1, math.min(i, count - i) / fade);
        final value = frequency == 0
            ? 0.0
            : math.sin(2 * math.pi * frequency * i / rate) * envelope * 0.8;
        samples.add((value * 32767).round());
      }
    }
    final data = ByteData(44 + samples.length * 2);
    void ascii(int offset, String text) {
      for (var i = 0; i < text.length; i++) {
        data.setUint8(offset + i, text.codeUnitAt(i));
      }
    }

    ascii(0, 'RIFF');
    data.setUint32(4, 36 + samples.length * 2, Endian.little);
    ascii(8, 'WAVE');
    ascii(12, 'fmt ');
    data.setUint32(16, 16, Endian.little);
    data.setUint16(20, 1, Endian.little);
    data.setUint16(22, 1, Endian.little);
    data.setUint32(24, rate, Endian.little);
    data.setUint32(28, rate * 2, Endian.little);
    data.setUint16(32, 2, Endian.little);
    data.setUint16(34, 16, Endian.little);
    ascii(36, 'data');
    data.setUint32(40, samples.length * 2, Endian.little);
    for (var i = 0; i < samples.length; i++) {
      data.setInt16(44 + i * 2, samples[i], Endian.little);
    }
    return data.buffer.asUint8List();
  }
}
