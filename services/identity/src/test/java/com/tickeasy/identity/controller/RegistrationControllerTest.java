package com.tickeasy.identity.controller;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.identity.model.dto.request.ConfirmEmailVerificationRequest;
import com.tickeasy.identity.model.dto.request.RegistrationRequest;
import com.tickeasy.identity.model.dto.request.SendEmailVerificationRequest;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.dto.response.RegistrationResponse;
import com.tickeasy.identity.model.dto.response.SendEmailVerificationResponse;
import com.tickeasy.identity.service.RegistrationService;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

class RegistrationControllerTest {

  private static class FakeRegistrationService implements RegistrationService {
    @Override
    public boolean matchesPendingRegistration(String email, String rawPassword) {
      return false;
    }

    RegistrationResponse regResponse;
    SendEmailVerificationResponse resendResponse;
    AuthSessionResponse confirmResponse;

    @Override
    public RegistrationResponse register(RegistrationRequest request) {
      return regResponse;
    }

    @Override
    public SendEmailVerificationResponse resendVerification(SendEmailVerificationRequest request) {
      return resendResponse;
    }

    @Override
    public AuthSessionResponse confirmVerification(ConfirmEmailVerificationRequest request) {
      return confirmResponse;
    }
  }

  private FakeRegistrationService registrationService;
  private RegistrationController registrationController;
  private EmailVerificationController emailVerificationController;

  @BeforeEach
  void setUp() {
    registrationService = new FakeRegistrationService();
    registrationController = new RegistrationController(registrationService);
    emailVerificationController = new EmailVerificationController(registrationService);
  }

  @Test
  void register_returnsCreatedWithEnvelope() {
    registrationService.regResponse =
        RegistrationResponse.builder()
            .email("user@example.com")
            .verificationRequired(true)
            .expiresInSeconds(600)
            .build();

    RegistrationRequest request =
        RegistrationRequest.builder()
            .email("user@example.com")
            .password("Password@123")
            .fullName("Nguyen Van A")
            .displayName("Van A")
            .termsAccepted(true)
            .termsVersion("v1.0")
            .build();

    ResponseEntity<ApiResponse<RegistrationResponse>> response =
        registrationController.register(request);

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
    assertThat(response.getBody()).isNotNull();
    assertThat(response.getBody().isSuccess()).isTrue();
    assertThat(response.getBody().getData().getEmail()).isEqualTo("user@example.com");
    assertThat(response.getBody().getData().isVerificationRequired()).isTrue();
    assertThat(response.getBody().getData().getExpiresInSeconds()).isEqualTo(600);
  }

  @Test
  void resendVerification_returnsOkWithEnvelope() {
    registrationService.resendResponse =
        SendEmailVerificationResponse.builder()
            .email("user@example.com")
            .expiresInSeconds(600)
            .build();

    SendEmailVerificationRequest request =
        SendEmailVerificationRequest.builder()
            .email("user@example.com")
            .purpose("REGISTRATION")
            .build();

    ResponseEntity<ApiResponse<SendEmailVerificationResponse>> response =
        emailVerificationController.resendVerification(request);

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(response.getBody()).isNotNull();
    assertThat(response.getBody().isSuccess()).isTrue();
    assertThat(response.getBody().getData().getEmail()).isEqualTo("user@example.com");
    assertThat(response.getBody().getData().getExpiresInSeconds()).isEqualTo(600);
  }

  @Test
  void confirmVerification_returnsOkWithAuthSession() {
    registrationService.confirmResponse =
        AuthSessionResponse.builder()
            .accessToken("access.token.jwt")
            .refreshToken("refresh-token-val")
            .tokenType("Bearer")
            .expiresIn(900)
            .account(
                AuthSessionResponse.AccountInfo.builder()
                    .id(UUID.randomUUID())
                    .email("user@example.com")
                    .displayName("Van A")
                    .roles(List.of("CUSTOMER"))
                    .organizationId(null)
                    .build())
            .build();

    ConfirmEmailVerificationRequest request =
        ConfirmEmailVerificationRequest.builder().email("user@example.com").otp("123456").build();

    ResponseEntity<ApiResponse<AuthSessionResponse>> response =
        emailVerificationController.confirmVerification(request);

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(response.getBody()).isNotNull();
    assertThat(response.getBody().isSuccess()).isTrue();
    assertThat(response.getBody().getData().getAccessToken()).isEqualTo("access.token.jwt");
    assertThat(response.getBody().getData().getRefreshToken()).isEqualTo("refresh-token-val");
    assertThat(response.getBody().getData().getAccount().getRoles()).contains("CUSTOMER");
  }
}
