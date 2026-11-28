package com.tickeasy.payment.provider;

public record ProviderRefundResult(
    Outcome outcome,
    String providerRefundId,
    String providerStatus,
    String errorCode,
    String errorMessage) {

  public enum Outcome {
    SUCCESS,
    UNKNOWN,
    RETRYABLE_FAILURE,
    PERMANENT_FAILURE
  }

  public static ProviderRefundResult success(String providerRefundId, String providerStatus) {
    return new ProviderRefundResult(Outcome.SUCCESS, providerRefundId, providerStatus, null, null);
  }

  public static ProviderRefundResult unknown(String providerStatus, String errorMessage) {
    return new ProviderRefundResult(Outcome.UNKNOWN, null, providerStatus, null, errorMessage);
  }

  public static ProviderRefundResult retryableFailure(
      String errorCode, String errorMessage, String providerStatus) {
    return new ProviderRefundResult(
        Outcome.RETRYABLE_FAILURE, null, providerStatus, errorCode, errorMessage);
  }

  public static ProviderRefundResult permanentFailure(
      String errorCode, String errorMessage, String providerStatus) {
    return new ProviderRefundResult(
        Outcome.PERMANENT_FAILURE, null, providerStatus, errorCode, errorMessage);
  }
}
