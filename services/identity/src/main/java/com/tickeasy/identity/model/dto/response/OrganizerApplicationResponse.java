package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.OrganizerApplicationRejectionReason;
import com.tickeasy.identity.model.enums.VerificationStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Organizer application data safe to return to its owner. */
public record OrganizerApplicationResponse(
    UUID id,
    VerificationStatus verificationStatus,
    OrganizationType orgType,
    String displayName,
    String logoKey,
    String description,
    String legalName,
    String taxCode,
    String address,
    String cityCode,
    String legalRepresentativeName,
    String idCardNumberMasked,
    String idCardFrontKey,
    String idCardBackKey,
    String businessLicenseKey,
    String bankCode,
    String bankName,
    String bankAccountNoMasked,
    String bankAccountHolder,
    String contactEmail,
    String contactPhone,
    String contractVersion,
    Instant contractAcceptedAt,
    String verificationNote,
    OrganizerApplicationRejectionReason rejectionReason,
    List<String> supplementFields,
    Instant supplementDeadlineAt,
    Instant submittedAt,
    Instant updatedAt) {}
