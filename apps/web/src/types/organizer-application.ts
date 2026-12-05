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
