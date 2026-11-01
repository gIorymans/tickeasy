package com.tickeasy.identity.controller;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.identity.model.dto.request.RegistrationRequest;
import com.tickeasy.identity.model.dto.response.RegistrationResponse;
import com.tickeasy.identity.service.RegistrationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/registrations")
@RequiredArgsConstructor
public class RegistrationController {

  private final RegistrationService registrationService;

  @PostMapping
  public ResponseEntity<ApiResponse<RegistrationResponse>> register(
      @Valid @RequestBody RegistrationRequest request) {
    RegistrationResponse response = registrationService.register(request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(response));
  }
}
