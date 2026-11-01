package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.identity.model.dto.request.OrganizerApplicationRequest;
import com.tickeasy.identity.model.dto.request.OrganizerApplicationSubmitRequest;
import com.tickeasy.identity.model.dto.response.OrganizerApplicationResponse;
import com.tickeasy.identity.model.dto.response.OrganizerDocumentResponse;
import com.tickeasy.identity.model.enums.OrganizerDocumentType;
import com.tickeasy.identity.service.OrganizerApplicationService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/organizer-applications")
@RequiredArgsConstructor
public class OrganizerApplicationController {

  private final OrganizerApplicationService organizerApplicationService;

  /** Creates the authenticated account's organizer application draft. */
  @PostMapping
  public ResponseEntity<ApiResponse<OrganizerApplicationResponse>> createApplication(
      @Valid @RequestBody(required = false) OrganizerApplicationRequest request) {
    OrganizerApplicationRequest effectiveRequest =
        request == null ? new OrganizerApplicationRequest() : request;
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(
            ApiResponse.success(
                organizerApplicationService.create(currentAccountId(), effectiveRequest)));
  }

  /** Returns the latest organizer application owned by the authenticated account. */
  @GetMapping("/current")
  public ResponseEntity<ApiResponse<OrganizerApplicationResponse>> getCurrentApplication() {
    return ResponseEntity.ok(
        ApiResponse.success(organizerApplicationService.getCurrent(currentAccountId())));
  }

  /** Saves editable organizer application fields while the application is a draft or supplement. */
  @PutMapping("/current")
  public ResponseEntity<ApiResponse<OrganizerApplicationResponse>> updateCurrentApplication(
      @Valid @RequestBody OrganizerApplicationRequest request) {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizerApplicationService.updateCurrent(currentAccountId(), request)));
  }

  /** Submits a complete organizer application and records electronic contract acceptance. */
  @PostMapping("/current/submit")
  public ResponseEntity<ApiResponse<OrganizerApplicationResponse>> submitCurrentApplication(
      @Valid @RequestBody OrganizerApplicationSubmitRequest request) {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizerApplicationService.submitCurrent(currentAccountId(), request)));
  }

  /** Stores a validated organizer application document and attaches it to an editable draft. */
  @PostMapping(value = "/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public ResponseEntity<ApiResponse<OrganizerDocumentResponse>> uploadDocument(
      @RequestPart("file") MultipartFile file,
      @RequestParam("documentType") OrganizerDocumentType documentType) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(
            ApiResponse.success(
                organizerApplicationService.uploadDocument(
                    currentAccountId(), documentType, file)));
  }

  private UUID currentAccountId() {
    UserContext context = UserContextHolder.get();
    if (context == null) {
      throw new UnauthorizedException();
    }
    return context.getUserId();
  }
}
