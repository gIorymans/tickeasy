package com.tickeasy.ticketing.model.dto;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class AttendeeRequestValidationTest {

  private static final String VALID_UUID = UUID.randomUUID().toString();
  private static ValidatorFactory validatorFactory;
  private static Validator validator;

  @BeforeAll
  static void setUpValidator() {
    validatorFactory = Validation.buildDefaultValidatorFactory();
    validator = validatorFactory.getValidator();
  }

  @AfterAll
  static void closeValidator() {
    if (validatorFactory != null) {
      validatorFactory.close();
    }
  }

  @Test
  void normalizesBlankFiltersAndLowercaseStatusAndPassesValidationForBothDtos() {
    CreateAttendeeExportRequest exportRequest =
        new CreateAttendeeExportRequest("   ", "  VIP ", " valid ", "  Nguyen  ");
    assertThat(exportRequest.sessionId()).isNull();
    assertThat(exportRequest.ticketClass()).isEqualTo("VIP");
    assertThat(exportRequest.status()).isEqualTo("VALID");
    assertThat(exportRequest.q()).isEqualTo("Nguyen");
    assertThat(validator.validate(exportRequest)).isEmpty();

    ListAttendeesRequest listRequest = new ListAttendeesRequest();
    listRequest.setSessionId("");
    listRequest.setTicketClass("  GA ");
    listRequest.setStatus(" checked_in ");
    listRequest.setQ("   ");
    assertThat(listRequest.getSessionId()).isNull();
    assertThat(listRequest.getTicketClass()).isEqualTo("GA");
    assertThat(listRequest.getStatus()).isEqualTo("CHECKED_IN");
    assertThat(listRequest.getQ()).isNull();
    assertThat(validator.validate(listRequest)).isEmpty();
  }

  @Test
  void rejectsInvalidUuidAndUnknownStatusWithValidationErrorInBothDtos() {
    CreateAttendeeExportRequest invalidExport =
        new CreateAttendeeExportRequest("not-a-uuid", null, "UNKNOWN", null);
    Set<ConstraintViolation<CreateAttendeeExportRequest>> exportViolations =
        validator.validate(invalidExport);
    assertThat(exportViolations)
        .extracting(ConstraintViolation::getMessage)
        .containsExactlyInAnyOrder("VALIDATION_ERROR", "VALIDATION_ERROR");

    ListAttendeesRequest invalidList = new ListAttendeesRequest();
    invalidList.setSessionId("not-a-uuid");
    invalidList.setStatus("UNKNOWN");
    Set<ConstraintViolation<ListAttendeesRequest>> listViolations = validator.validate(invalidList);
    assertThat(listViolations)
        .extracting(ConstraintViolation::getMessage)
        .containsExactlyInAnyOrder("VALIDATION_ERROR", "VALIDATION_ERROR");

    CreateAttendeeExportRequest validExport =
        new CreateAttendeeExportRequest(VALID_UUID, null, "VOIDED", null);
    assertThat(validator.validate(validExport)).isEmpty();

    ListAttendeesRequest validList = new ListAttendeesRequest();
    validList.setSessionId(VALID_UUID);
    validList.setStatus("CANCELLATION_PENDING");
    assertThat(validator.validate(validList)).isEmpty();
  }
}
