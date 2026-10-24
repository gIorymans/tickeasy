package com.tickeasy.identity.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.GlobalExceptionHandler;
import com.tickeasy.identity.model.dto.AuthResponse;
import com.tickeasy.identity.model.dto.LoginRequest;
import com.tickeasy.identity.model.dto.RefreshTokenRequest;
import com.tickeasy.identity.service.AuthService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** Controller Slice Test mẫu (@WebMvcTest) cho AuthController. */
@WebMvcTest(AuthController.class)
@AutoConfigureMockMvc(addFilters = false)
@Import(GlobalExceptionHandler.class)
class AuthControllerTest {

  @Autowired private MockMvc mockMvc;
  @Autowired private ObjectMapper objectMapper;

  @MockBean private AuthService authService;

  @Test
  @DisplayName("POST /api/v1/auth/login: Trả về 200 OK và ApiResponse khi input hợp lệ")
  void login_Success() throws Exception {
    LoginRequest request =
        LoginRequest.builder().email("user@example.com").password("secret123").build();

    AuthResponse authResponse =
        AuthResponse.builder()
            .accessToken("mock_access_token")
            .refreshToken("mock_refresh_token")
            .build();

    when(authService.login(any(LoginRequest.class))).thenReturn(authResponse);

    mockMvc
        .perform(
            post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true))
        .andExpect(jsonPath("$.status").value(200))
        .andExpect(jsonPath("$.code").value("SUCCESS"))
        .andExpect(jsonPath("$.data.accessToken").value("mock_access_token"))
        .andExpect(jsonPath("$.data.refreshToken").value("mock_refresh_token"));
  }

  @Test
  @DisplayName("POST /api/v1/auth/login: Trả về 400 Bad Request khi email trống")
  void login_ValidationError_WhenEmailBlank() throws Exception {
    LoginRequest request = LoginRequest.builder().email("").password("secret123").build();

    mockMvc
        .perform(
            post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.success").value(false));
  }

  @Test
  @DisplayName("POST /api/v1/auth/refresh: Thành công trả về 200 OK")
  void refresh_Success() throws Exception {
    RefreshTokenRequest request =
        RefreshTokenRequest.builder().refreshToken("valid_refresh_token").build();

    AuthResponse authResponse =
        AuthResponse.builder()
            .accessToken("new_access_token")
            .refreshToken("valid_refresh_token")
            .build();

    when(authService.refresh("valid_refresh_token")).thenReturn(authResponse);

    mockMvc
        .perform(
            post("/api/v1/auth/refresh")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true))
        .andExpect(jsonPath("$.data.accessToken").value("new_access_token"));
  }

  @Test
  @DisplayName("POST /api/v1/auth/logout: Thành công trả về 200 OK")
  void logout_Success() throws Exception {
    RefreshTokenRequest request =
        RefreshTokenRequest.builder().refreshToken("valid_refresh_token").build();

    mockMvc
        .perform(
            post("/api/v1/auth/logout")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true));
  }
}
