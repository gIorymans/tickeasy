package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.config.JwtTokenProvider;
import com.tickeasy.identity.model.dto.AuthResponse;
import com.tickeasy.identity.model.dto.LoginRequest;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.impl.AuthServiceImpl;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Unit Test mẫu cho Service layer (Mockito). Mẫu đối chiếu cho các Agent và Backend Developer khi
 * viết test.
 */
@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

  @Mock private AccountRepository accountRepository;
  @Mock private OrganizationMembershipRepository membershipRepository;
  @Mock private RoleRepository roleRepository;
  @Mock private PasswordEncoder passwordEncoder;
  @Mock private JwtTokenProvider tokenProvider;
  @Mock private RedisService redisService;

  @InjectMocks private AuthServiceImpl authService;

  private Account mockAccount;
  private LoginRequest loginRequest;

  @BeforeEach
  void setUp() {
    mockAccount =
        Account.builder()
            .email("test@example.com")
            .passwordHash("encoded_password")
            .status(AccountStatus.ACTIVE)
            .build();
    mockAccount.setId(UUID.randomUUID());

    loginRequest =
        LoginRequest.builder().email("test@example.com").password("raw_password").build();
  }

  @Test
  @DisplayName("login: Thành công khi email và mật khẩu hợp lệ")
  void login_Success() {
    when(accountRepository.findByEmail("test@example.com")).thenReturn(Optional.of(mockAccount));
    when(passwordEncoder.matches("raw_password", "encoded_password")).thenReturn(true);
    when(tokenProvider.generateAccessToken(mockAccount.getId(), UserRole.ROLE_USER.name(), null))
        .thenReturn("access_token_xyz");
    when(tokenProvider.generateRefreshToken(mockAccount.getId())).thenReturn("refresh_token_xyz");

    AuthResponse response = authService.login(loginRequest);

    assertThat(response).isNotNull();
    assertThat(response.getAccessToken()).isEqualTo("access_token_xyz");
    assertThat(response.getRefreshToken()).isEqualTo("refresh_token_xyz");

    verify(redisService)
        .setWithTTL(
            eq("refresh_token:" + mockAccount.getId()),
            eq("refresh_token_xyz"),
            eq(7L),
            eq(TimeUnit.DAYS));
  }

  @Test
  @DisplayName("login: Ném UnauthorizedException khi email không tồn tại")
  void login_ThrowsException_WhenEmailNotFound() {
    when(accountRepository.findByEmail("notfound@example.com")).thenReturn(Optional.empty());

    LoginRequest invalidRequest =
        LoginRequest.builder().email("notfound@example.com").password("pass").build();

    assertThatThrownBy(() -> authService.login(invalidRequest))
        .isInstanceOf(UnauthorizedException.class);

    verify(passwordEncoder, never()).matches(anyString(), anyString());
  }

  @Test
  @DisplayName("login: Ném UnauthorizedException khi mật khẩu sai")
  void login_ThrowsException_WhenPasswordMismatch() {
    when(accountRepository.findByEmail("test@example.com")).thenReturn(Optional.of(mockAccount));
    when(passwordEncoder.matches("wrong_password", "encoded_password")).thenReturn(false);

    LoginRequest invalidRequest =
        LoginRequest.builder().email("test@example.com").password("wrong_password").build();

    assertThatThrownBy(() -> authService.login(invalidRequest))
        .isInstanceOf(UnauthorizedException.class);
  }
}
