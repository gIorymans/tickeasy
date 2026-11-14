import type { OrganizerApplicationRejectionReason } from "./admin";

/**
 * Organizer (BTC) application, business rules 3.1-3.4. identity-service only stores
 * `organizations.verification_status` (PENDING, APPROVED, REJECTED); the seven states below follow
 * the business document until the database design adds the application lifecycle.
 */
export type ApplicationStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "REVIEWING"
  | "NEEDS_INFO"
  | "APPROVED"
  | "REJECTED"
  | "EXPIRED";

/** identity-service `organizations.org_type`: individual or household business, or company. */
export type OrganizerType = "INDIVIDUAL" | "BUSINESS";

/** Uploaded legal document or logo, stored encrypted on object storage (rule 3.1). */
export interface DocumentRefDto {
  key: string;
  file_name: string;
  content_type: string;
}

export interface ApplicationFormDto {
  org_type: OrganizerType;
  legal_name: string;
  tax_code: string;
  id_card_front: DocumentRefDto | null;
  id_card_back: DocumentRefDto | null;
  household_license: DocumentRefDto | null;
  business_license: DocumentRefDto | null;
  representative_name: string;
  representative_id_number: string;
  address: string;
  city_code: string;
  contact_email: string;
  phone: string;
  /** True once `phone` was confirmed by SMS code; editing the number clears it. */
  phone_verified: boolean;
  bank_code: string;
  bank_account_number: string;
  bank_account_holder: string;
  display_name: string;
  logo: DocumentRefDto | null;
  description: string;
  /** Contract version accepted, null until the applicant accepts it. */
  accepted_contract_version: string | null;
}

/** Field the admin asked to correct, with the admin's note verbatim (rule 3.4). */
export interface RequestedCorrectionDto {
  field: ApplicationFieldKey;
  note: string;
}

export interface ApplicationDto {
  id: string;
  status: ApplicationStatus;
  form: ApplicationFormDto;
  updated_at: string;
  submitted_at: string | null;
  /** SLA of 2 working days per submission (rule 3.2). */
  review_due_at: string | null;
  /** 14-day correction deadline while NEEDS_INFO (rule 3.4). */
  correction_due_at: string | null;
  requested_corrections: RequestedCorrectionDto[];
  /** Reason picked from the admin catalog plus the admin note, when REJECTED. */
  rejection: { reason: OrganizerApplicationRejectionReason | null; note: string } | null;
}

export interface BankDto {
  code: string;
  name: string;
}

/** Organizer service contract the applicant accepts electronically (rule 3.1). */
export interface OrganizerContractDto {
  version: string;
  title: string;
  sections: { heading: string; body: string }[];
}

/** Form keys, shared by the form, the admin's correction requests and the field locks. */
export const APPLICATION_FIELD_KEYS = [
  "orgType",
  "legalName",
  "taxCode",
  "idCardFront",
  "idCardBack",
  "householdLicense",
  "businessLicense",
  "representativeName",
  "representativeIdNumber",
  "address",
  "cityCode",
  "contactEmail",
  "phone",
  "bankCode",
  "bankAccountNumber",
  "bankAccountHolder",
  "displayName",
  "logo",
  "description",
] as const;

export type ApplicationFieldKey = (typeof APPLICATION_FIELD_KEYS)[number];

export interface DocumentRef {
  key: string;
  fileName: string;
  contentType: string;
}

export interface ApplicationForm {
  orgType: OrganizerType;
  legalName: string;
  taxCode: string;
  idCardFront: DocumentRef | null;
  idCardBack: DocumentRef | null;
  householdLicense: DocumentRef | null;
  businessLicense: DocumentRef | null;
  representativeName: string;
  representativeIdNumber: string;
  address: string;
  cityCode: string;
  contactEmail: string;
  phone: string;
  phoneVerified: boolean;
  bankCode: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  displayName: string;
  logo: DocumentRef | null;
  description: string;
  acceptedContractVersion: string | null;
}

export interface OrganizerApplication {
  id: string;
  status: ApplicationStatus;
  form: ApplicationForm;
  updatedAt: string;
  submittedAt: string | null;
  reviewDueAt: string | null;
  correctionDueAt: string | null;
  requestedCorrections: { field: ApplicationFieldKey; note: string }[];
  /** `reason` is the Identity catalog code; null for an older rejection made without one. */
  rejection: { reason: OrganizerApplicationRejectionReason | null; note: string } | null;
}

export type Bank = BankDto;
export type OrganizerContract = OrganizerContractDto;
