import { API_PATHS } from "@/config/api";
import { IDENTITY_API_PATHS, IS_IDENTITY_MOCK } from "@/config/identity";
import type { AppLocale } from "@/i18n/routing";
import { apiRequest } from "@/lib/api/client";
import { isApiError } from "@/lib/api/api-error";
import { identityDataRequest } from "@/lib/identity/client";
import { withMockLatency } from "@/mocks/mock-utils";
import {
  mockGetApplication,
  mockGetBanks,
  mockGetContract,
  mockSaveDraft,
  mockStartNewApplication,
  mockSubmitApplication,
  mockUploadDocument,
} from "@/mocks/organizer-application.mock";
import type { OrganizerApplicationRejectionReason } from "@/types/admin";
import type {
  ApplicationDto,
  ApplicationFieldKey,
  ApplicationForm,
  ApplicationFormDto,
  Bank,
  BankDto,
  DocumentRef,
  DocumentRefDto,
  OrganizerApplication,
  OrganizerContract,
} from "@/types/organizer-application";

interface IdentityApplicationDto {
  id: string;
  verificationStatus: "DRAFT" | "PENDING" | "REVIEWING" | "NEED_INFO" | "APPROVED" | "REJECTED" | "EXPIRED";
  orgType: "INDIVIDUAL" | "BUSINESS";
  displayName: string | null;
  logoKey: string | null;
  description: string | null;
  legalName: string | null;
  taxCode: string | null;
  address: string | null;
  cityCode: string | null;
  legalRepresentativeName: string | null;
  idCardNumberMasked: string | null;
  idCardFrontKey: string | null;
  idCardBackKey: string | null;
  businessLicenseKey: string | null;
  bankCode: string | null;
  bankName: string | null;
  bankAccountNoMasked: string | null;
  bankAccountHolder: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contractVersion: string | null;
  verificationNote: string | null;
  /** Null unless the application is NEED_INFO. */
  supplementFields: string[] | null;
  rejectionReason: OrganizerApplicationRejectionReason | null;
  supplementDeadlineAt: string | null;
  submittedAt: string | null;
  updatedAt: string;
}

interface IdentityOrganizerContractDto {
  version: string;
  title: string;
  termsSummary: string[];
  contentMarkdown: string;
}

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
    cityCode: dto.city_code,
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
    city_code: form.cityCode,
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

function documentFromKey(key: string | null, label: string): DocumentRef | null {
  return key ? { key, fileName: label, contentType: "application/octet-stream" } : null;
}

/**
 * Identity names supplement fields after its own columns; the form names them after its inputs.
 * The bank is one picker on the form, so Identity's bank code and bank name both open it.
 */
const FIELD_FROM_IDENTITY: Record<string, ApplicationFieldKey> = {
  orgType: "orgType",
  legalName: "legalName",
  taxCode: "taxCode",
  legalRepresentativeName: "representativeName",
  idCardNumber: "representativeIdNumber",
  idCardFrontKey: "idCardFront",
  idCardBackKey: "idCardBack",
  businessLicenseKey: "businessLicense",
  address: "address",
  cityCode: "cityCode",
  contactEmail: "contactEmail",
  contactPhone: "phone",
  bankCode: "bankCode",
  bankName: "bankCode",
  bankAccountNo: "bankAccountNumber",
  bankAccountHolder: "bankAccountHolder",
  displayName: "displayName",
  logoKey: "logo",
  description: "description",
};

/** Form fields the reviewer reopened, once each, in the order Identity sent them. */
function toRequestedFields(supplementFields: string[] | null): ApplicationFieldKey[] {
  const fields = (supplementFields ?? []).flatMap((field) => {
    const key = FIELD_FROM_IDENTITY[field];
    return key ? [key] : [];
  });
  return [...new Set(fields)];
}

function toIdentityApplication(dto: IdentityApplicationDto): OrganizerApplication {
  const statusMap: Record<IdentityApplicationDto["verificationStatus"], OrganizerApplication["status"]> = {
    DRAFT: "DRAFT",
    PENDING: "SUBMITTED",
    REVIEWING: "REVIEWING",
    NEED_INFO: "NEEDS_INFO",
    APPROVED: "APPROVED",
    REJECTED: "REJECTED",
    EXPIRED: "EXPIRED",
  };
  return {
    id: dto.id,
    status: statusMap[dto.verificationStatus],
    form: {
      orgType: dto.orgType,
      legalName: dto.legalName ?? "",
      taxCode: dto.taxCode ?? "",
      idCardFront: documentFromKey(dto.idCardFrontKey, "CCCD mặt trước"),
      idCardBack: documentFromKey(dto.idCardBackKey, "CCCD mặt sau"),
      // Identity keeps one certificate key; the form shows it in the field of the organizer type.
      householdLicense: dto.orgType === "INDIVIDUAL" ? documentFromKey(dto.businessLicenseKey, "Giấy chứng nhận đăng ký") : null,
      businessLicense: dto.orgType === "BUSINESS" ? documentFromKey(dto.businessLicenseKey, "Giấy chứng nhận đăng ký") : null,
      representativeName: dto.legalRepresentativeName ?? "",
      representativeIdNumber: dto.idCardNumberMasked ?? "",
      address: dto.address ?? "",
      cityCode: dto.cityCode ?? "",
      contactEmail: dto.contactEmail ?? "",
      phone: dto.contactPhone ?? "",
      phoneVerified: true,
      bankCode: dto.bankCode ?? "",
      bankAccountNumber: dto.bankAccountNoMasked ?? "",
      bankAccountHolder: dto.bankAccountHolder ?? "",
      displayName: dto.displayName ?? "",
      logo: documentFromKey(dto.logoKey, "Logo"),
      description: dto.description ?? "",
      acceptedContractVersion: dto.contractVersion,
    },
    updatedAt: dto.updatedAt,
    submittedAt: dto.submittedAt,
    reviewDueAt: null,
    correctionDueAt: dto.supplementDeadlineAt,
    requestedCorrections: toRequestedFields(dto.supplementFields).map((field) => ({
      field,
      note: dto.verificationNote ?? "",
    })),
    rejection:
      dto.verificationStatus === "REJECTED"
        ? { reason: dto.rejectionReason, note: dto.verificationNote ?? "" }
        : null,
  };
}

let cachedBanks: Bank[] = [];

function toIdentityDraft(form: ApplicationForm) {
  const bank = cachedBanks.find((b) => b.code === form.bankCode);
  const trimmedBankCode = form.bankCode.trim();
  const resolvedBankName = (bank?.name || trimmedBankCode).trim();

  return {
    displayName: form.displayName.trim() || undefined,
    orgType: form.orgType,
    description: form.description?.trim() || null,
    legalName: form.legalName.trim() || undefined,
    taxCode: form.taxCode.trim() || undefined,
    address: form.address.trim() || undefined,
    cityCode: form.cityCode.trim() || undefined,
    legalRepresentativeName: form.representativeName.trim() || undefined,
    idCardNumber:
      form.representativeIdNumber &&
      !form.representativeIdNumber.includes("*") &&
      /^\d{12}$/.test(form.representativeIdNumber.trim())
        ? form.representativeIdNumber.trim()
        : undefined,
    bankCode: trimmedBankCode || undefined,
    bankName: trimmedBankCode ? resolvedBankName || undefined : undefined,
    bankAccountNo:
      form.bankAccountNumber &&
      !form.bankAccountNumber.includes("*") &&
      /^\d{6,20}$/.test(form.bankAccountNumber.trim())
        ? form.bankAccountNumber.trim()
        : undefined,
    bankAccountHolder: form.bankAccountHolder.trim() || undefined,
    contactEmail: form.contactEmail.trim() || undefined,
    contactPhone: form.phone.trim() || undefined,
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
  if (IS_IDENTITY_MOCK) {
    const response = await withMockLatency(mockGetApplication, signal);
    return response.data && toApplication(response.data);
  }
  try {
    return toIdentityApplication(await identityDataRequest<IdentityApplicationDto>(IDENTITY_API_PATHS.currentApplication, { signal }));
  } catch (error) {
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  }
}

/**
 * Saves the form as a draft, creating the application on the first save.
 * @throws ApiError `IDENTITY_APPLICATION_LOCKED` once submitted or closed
 */
export async function saveApplicationDraft(form: ApplicationForm): Promise<OrganizerApplication> {
  if (IS_IDENTITY_MOCK) {
    const response = await withMockLatency(() => mockSaveDraft(toFormDto(form)));
    return toApplication(response.data);
  }
  try {
    return toIdentityApplication(await identityDataRequest<IdentityApplicationDto>(IDENTITY_API_PATHS.currentApplication, {
      method: "PUT",
      body: JSON.stringify(toIdentityDraft(form)),
    }));
  } catch (error) {
    if (!isApiError(error) || error.status !== 404) throw error;
    await identityDataRequest<IdentityApplicationDto>(IDENTITY_API_PATHS.organizerApplications, { method: "POST" });
    return toIdentityApplication(await identityDataRequest<IdentityApplicationDto>(IDENTITY_API_PATHS.currentApplication, {
      method: "PUT",
      body: JSON.stringify(toIdentityDraft(form)),
    }));
  }
}

/**
 * Submits the application, or the corrections the admin asked for.
 * @throws ApiError `IDENTITY_TAX_CODE_TAKEN`, `IDENTITY_PHONE_NOT_VERIFIED`, `IDENTITY_ALREADY_ORG_MEMBER`
 */
export async function submitApplication(form: ApplicationForm): Promise<OrganizerApplication> {
  if (IS_IDENTITY_MOCK) {
    const response = await withMockLatency(() => mockSubmitApplication(toFormDto(form)));
    return toApplication(response.data);
  }
  await saveApplicationDraft(form);
  return toIdentityApplication(await identityDataRequest<IdentityApplicationDto>(IDENTITY_API_PATHS.submitApplication, {
    method: "POST",
    body: JSON.stringify({ contractVersion: form.acceptedContractVersion, contractAccepted: true }),
  }));
}

/** Starts a new application after a rejected or expired one, prefilled from it. */
export async function startNewApplication(): Promise<OrganizerApplication> {
  if (IS_IDENTITY_MOCK) return toApplication((await withMockLatency(mockStartNewApplication)).data);
  return toIdentityApplication(await identityDataRequest<IdentityApplicationDto>(
    IDENTITY_API_PATHS.organizerApplications,
    { method: "POST" },
  ));
}

/** Uploads a legal document or logo; the gateway stores it encrypted and returns its key. */
export async function uploadApplicationDocument(
  file: File,
  documentType: "ID_CARD_FRONT" | "ID_CARD_BACK" | "BUSINESS_LICENSE" | "LOGO",
): Promise<DocumentRef> {
  let dto: DocumentRefDto;
  if (IS_IDENTITY_MOCK) {
    dto = (await withMockLatency(() => mockUploadDocument(file))).data;
  } else {
    const body = new FormData();
    body.append("file", file);
    body.append("documentType", documentType);
    const result = await identityDataRequest<{ documentKey: string; documentType: string }>(
      IDENTITY_API_PATHS.applicationDocuments,
      { method: "POST", body },
    );
    return { key: result.documentKey, fileName: file.name, contentType: file.type };
  }
  return toDocumentRef(dto);
}


/** Banks a payout account can be opened at. */
export async function fetchBanks(signal?: AbortSignal): Promise<Bank[]> {
  const response = IS_IDENTITY_MOCK
    ? await withMockLatency(mockGetBanks, signal)
    : await apiRequest<BankDto[]>(API_PATHS.banks, { signal });
  cachedBanks = response.data;
  return response.data;
}

/** Current organizer service contract in the page language. */
export async function fetchOrganizerContract(
  locale: AppLocale,
  signal?: AbortSignal,
): Promise<OrganizerContract> {
  if (IS_IDENTITY_MOCK) return (await withMockLatency(() => mockGetContract(locale), signal)).data;
  const response = await identityDataRequest<IdentityOrganizerContractDto>(IDENTITY_API_PATHS.organizerContract, {
    signal,
    headers: { "Accept-Language": locale },
  });
  return {
    version: response.version,
    title: response.title,
    sections: response.termsSummary.map((body, index) => ({ heading: `${index + 1}.`, body })),
  };
}
