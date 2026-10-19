import { API_PATHS, IS_MOCK_API } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { apiRequest } from "@/lib/api/client";
import { withMockLatency } from "@/mocks/mock-utils";
import {
  mockGetApplication,
  mockGetBanks,
  mockGetContract,
  mockSaveDraft,
  mockSendPhoneOtp,
  mockStartNewApplication,
  mockSubmitApplication,
  mockUploadDocument,
  mockVerifyPhoneOtp,
} from "@/mocks/organizer-application.mock";
import type {
  ApplicationDto,
  ApplicationForm,
  ApplicationFormDto,
  Bank,
  BankDto,
  DocumentRef,
  DocumentRefDto,
  OrganizerApplication,
  OrganizerContract,
  OrganizerContractDto,
} from "@/types/organizer-application";

const JSON_HEADERS = { "Content-Type": "application/json" };

function toDocumentRef(dto: DocumentRefDto): DocumentRef {
  return { key: dto.key, fileName: dto.file_name, contentType: dto.content_type };
}

function toDocument(dto: DocumentRefDto | null): DocumentRef | null {
  return dto && toDocumentRef(dto);
}

function toDocumentDto(ref: DocumentRef | null): DocumentRefDto | null {
  return ref && { key: ref.key, file_name: ref.fileName, content_type: ref.contentType };
}

function toForm(dto: ApplicationFormDto): ApplicationForm {
  return {
    orgType: dto.org_type,
    legalName: dto.legal_name,
    taxCode: dto.tax_code,
    idCardFront: toDocument(dto.id_card_front),
    idCardBack: toDocument(dto.id_card_back),
    householdLicense: toDocument(dto.household_license),
    businessLicense: toDocument(dto.business_license),
    representativeName: dto.representative_name,
    representativeIdNumber: dto.representative_id_number,
    address: dto.address,
    contactEmail: dto.contact_email,
    phone: dto.phone,
    phoneVerified: dto.phone_verified,
    bankCode: dto.bank_code,
    bankAccountNumber: dto.bank_account_number,
    bankAccountHolder: dto.bank_account_holder,
    displayName: dto.display_name,
    logo: toDocument(dto.logo),
    description: dto.description,
    acceptedContractVersion: dto.accepted_contract_version,
  };
}

function toFormDto(form: ApplicationForm): ApplicationFormDto {
  return {
    org_type: form.orgType,
    legal_name: form.legalName,
    tax_code: form.taxCode,
    id_card_front: toDocumentDto(form.idCardFront),
    id_card_back: toDocumentDto(form.idCardBack),
    household_license: toDocumentDto(form.householdLicense),
    business_license: toDocumentDto(form.businessLicense),
    representative_name: form.representativeName,
    representative_id_number: form.representativeIdNumber,
    address: form.address,
    contact_email: form.contactEmail,
    phone: form.phone,
    phone_verified: form.phoneVerified,
    bank_code: form.bankCode,
    bank_account_number: form.bankAccountNumber,
    bank_account_holder: form.bankAccountHolder,
    display_name: form.displayName,
    logo: toDocumentDto(form.logo),
    description: form.description,
    accepted_contract_version: form.acceptedContractVersion,
  };
}

function toApplication(dto: ApplicationDto): OrganizerApplication {
  return {
    id: dto.id,
    status: dto.status,
    form: toForm(dto.form),
    updatedAt: dto.updated_at,
    submittedAt: dto.submitted_at,
    reviewDueAt: dto.review_due_at,
    correctionDueAt: dto.correction_due_at,
    requestedCorrections: dto.requested_corrections,
    rejection: dto.rejection,
  };
}

/**
 * Loads the signed-in account's latest organizer application.
 * @returns the application, or null when the account never applied
 */
export async function fetchApplication(signal?: AbortSignal): Promise<OrganizerApplication | null> {
  const response = IS_MOCK_API
    ? await withMockLatency(mockGetApplication, signal)
    : await apiRequest<ApplicationDto | null>(API_PATHS.organizerApplication, { signal });
  return response.data && toApplication(response.data);
}

/**
 * Saves the form as a draft, creating the application on the first save.
 * @throws ApiError `IDENTITY_APPLICATION_LOCKED` once submitted or closed
 */
export async function saveApplicationDraft(form: ApplicationForm): Promise<OrganizerApplication> {
  const body = toFormDto(form);
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockSaveDraft(body))
    : await apiRequest<ApplicationDto>(API_PATHS.organizerApplication, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
      });
  return toApplication(response.data);
}

/**
 * Submits the application, or the corrections the admin asked for.
 * @throws ApiError `IDENTITY_TAX_CODE_TAKEN`, `IDENTITY_PHONE_NOT_VERIFIED`, `IDENTITY_ALREADY_ORG_MEMBER`
 */
export async function submitApplication(form: ApplicationForm): Promise<OrganizerApplication> {
  const body = toFormDto(form);
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockSubmitApplication(body))
    : await apiRequest<ApplicationDto>(API_PATHS.organizerApplicationSubmit, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
      });
  return toApplication(response.data);
}

/** Starts a new application after a rejected or expired one, prefilled from it. */
export async function startNewApplication(): Promise<OrganizerApplication> {
  const response = IS_MOCK_API
    ? await withMockLatency(mockStartNewApplication)
    : await apiRequest<ApplicationDto>(API_PATHS.organizerApplications, { method: "POST" });
  return toApplication(response.data);
}

/** Uploads a legal document or logo; the gateway stores it encrypted and returns its key. */
export async function uploadApplicationDocument(file: File): Promise<DocumentRef> {
  let dto: DocumentRefDto;
  if (IS_MOCK_API) {
    dto = (await withMockLatency(() => mockUploadDocument(file))).data;
  } else {
    const body = new FormData();
    body.append("file", file);
    dto = (await apiRequest<DocumentRefDto>(API_PATHS.organizerDocuments, { method: "POST", body })).data;
  }
  return toDocumentRef(dto);
}

/**
 * Sends an SMS code to `phone`.
 * @returns seconds to wait before asking for another code
 */
export async function sendPhoneVerificationCode(phone: string): Promise<number> {
  const response = IS_MOCK_API
    ? await withMockLatency(mockSendPhoneOtp)
    : await apiRequest<{ resend_after_seconds: number }>(API_PATHS.phoneVerification, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ phone }),
      });
  return response.data.resend_after_seconds;
}

/**
 * Confirms the SMS code for `phone`.
 * @throws ApiError `IDENTITY_OTP_INVALID` when the code is wrong or expired
 */
export async function confirmPhoneVerificationCode(phone: string, code: string): Promise<void> {
  if (IS_MOCK_API) {
    await withMockLatency(() => mockVerifyPhoneOtp(phone, code));
    return;
  }
  await apiRequest(API_PATHS.phoneVerificationConfirm, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ phone, code }),
  });
}

/** Banks a payout account can be opened at. */
export async function fetchBanks(signal?: AbortSignal): Promise<Bank[]> {
  const response = IS_MOCK_API
    ? await withMockLatency(mockGetBanks, signal)
    : await apiRequest<BankDto[]>(API_PATHS.banks, { signal });
  return response.data;
}

/** Current organizer service contract in the page language. */
export async function fetchOrganizerContract(
  locale: AppLocale,
  signal?: AbortSignal,
): Promise<OrganizerContract> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetContract(locale), signal)
    : await apiRequest<OrganizerContractDto>(API_PATHS.organizerContract, {
        signal,
        headers: { "Accept-Language": locale },
      });
  return response.data;
}
