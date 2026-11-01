package com.tickeasy.identity.model.dto;

import com.tickeasy.identity.model.enums.OrganizerDocumentType;

/** Result of storing an organizer application document. */
public record OrganizerDocumentResponse(String documentKey, OrganizerDocumentType documentType) {}
