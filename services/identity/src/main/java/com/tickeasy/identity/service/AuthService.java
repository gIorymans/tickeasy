package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.AuthResponse;
import com.tickeasy.identity.model.dto.LoginRequest;

public interface AuthService {
  AuthResponse login(LoginRequest request);

  AuthResponse refresh(String refreshToken);

  void logout(String refreshToken);
}
