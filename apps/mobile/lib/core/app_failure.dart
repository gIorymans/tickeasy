enum FailureKind {
  invalidCredentials,
  accountLocked,
  network,
  expired,
  revoked,
  storage,
  unavailable,
  malformed,
  configuration,
  checkinAccessDenied,
}

/// A safe, localized domain failure. Never contains credentials or tokens.
class AppFailure implements Exception {
  const AppFailure(this.kind);
  final FailureKind kind;
}
