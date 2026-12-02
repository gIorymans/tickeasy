import { IDENTITY_API_PATHS } from "@/config/identity";
import type { AppLocale } from "@/i18n/routing";
import { isApiError } from "@/lib/api/api-error";
import { identityDataRequest } from "@/lib/identity/client";
import { EMAIL_PATTERN, normalizePhone, PHONE_PATTERN } from "@/lib/validation/contact-patterns";
import type { OrganizerApplicationRejectionReason } from "@/types/admin";
import type {
  ApplicationFieldKey,
  ApplicationForm,
  Bank,
  BankDto,
  DocumentRef,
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
let hasEditableDraft = false;
let ensureDraftInFlight: Promise<void> | null = null;
/**
 * Serializes mutations against the user's Organization draft (`POST /organizer-applications`,
 * `PUT /current`, `POST /documents`, `POST /current/submit`). Identity uses optimistic locking
 * (`@Version`) on the `organizations` row, so an autosave firing while a document is uploading
 * would otherwise collide with `StaleObjectStateException` (HTTP 500).
 */
let applicationWriteQueue: Promise<unknown> = Promise.resolve();

function enqueueApplicationWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = applicationWriteQueue.then(task, task);
  applicationWriteQueue = next.catch(() => undefined);
  return next;
}

const TAX_CODE_PATTERN = /^(\d{10}(-\d{3})?|\d{12})$/;

function normalizeDraftPhone(raw: string): string {
  const cleaned = normalizePhone(raw).trim();
  if (cleaned.startsWith("+84") && cleaned.length === 12) {
    return `0${cleaned.slice(3)}`;
  }
  return cleaned;
}

function toIdentityDraft(form: ApplicationForm) {
  const bank = cachedBanks.find((b) => b.code === form.bankCode);
  const trimmedBankCode = form.bankCode.trim();
  const resolvedBankName = (bank?.name || trimmedBankCode).trim();
  const trimmedTaxCode = form.taxCode.trim();
  const trimmedEmail = form.contactEmail.trim();
  const normalizedPhone = normalizeDraftPhone(form.phone);

  return {
    displayName: form.displayName.trim() || undefined,
    orgType: form.orgType,
    description: form.description?.trim() || null,
    legalName: form.legalName.trim() || undefined,
    taxCode: TAX_CODE_PATTERN.test(trimmedTaxCode) ? trimmedTaxCode : undefined,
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
    contactEmail: EMAIL_PATTERN.test(trimmedEmail) ? trimmedEmail : undefined,
    contactPhone: PHONE_PATTERN.test(normalizedPhone) ? normalizedPhone : undefined,
  };
}

/**
 * Ensures an editable draft exists on Identity before uploading documents or saving fields.
 * Identity's `POST /organizer-applications/documents` only attaches the uploaded key to the
 * application when a DRAFT/NEED_INFO row already exists.
 */
async function ensureEditableDraft(): Promise<void> {
  if (hasEditableDraft) return;
  if (ensureDraftInFlight) return ensureDraftInFlight;

  ensureDraftInFlight = (async () => {
    try {
      await identityDataRequest<IdentityApplicationDto>(IDENTITY_API_PATHS.organizerApplications, {
        method: "POST",
      });
      hasEditableDraft = true;
    } catch (error) {
      // A draft may already exist from another tab or prior request.
      if (isApiError(error) && error.code === "ORG_APP_ALREADY_IN_ORGANIZATION") {
        hasEditableDraft = true;
        return;
      }
      throw error;
    } finally {
      ensureDraftInFlight = null;
    }
  })();

  return ensureDraftInFlight;
}

/**
 * Loads the signed-in account's latest organizer application.
 * @returns the application, or null when the account never applied
 */
export async function fetchApplication(signal?: AbortSignal): Promise<OrganizerApplication | null> {
  try {
    const application = toIdentityApplication(
      await identityDataRequest<IdentityApplicationDto>(IDENTITY_API_PATHS.currentApplication, { signal }),
    );
    hasEditableDraft = application.status === "DRAFT" || application.status === "NEEDS_INFO";
    return application;
  } catch (error) {
    if (isApiError(error) && error.status === 404) {
      hasEditableDraft = false;
      return null;
    }
    throw error;
  }
}

async function saveApplicationDraftInternal(form: ApplicationForm): Promise<OrganizerApplication> {
  await ensureEditableDraft();
  try {
    const application = toIdentityApplication(
      await identityDataRequest<IdentityApplicationDto>(IDENTITY_API_PATHS.currentApplication, {
        method: "PUT",
        body: JSON.stringify(toIdentityDraft(form)),
      }),
    );
    hasEditableDraft = application.status === "DRAFT" || application.status === "NEEDS_INFO";
    return application;
  } catch (error) {
    if (!isApiError(error) || error.status !== 404) throw error;
    hasEditableDraft = false;
    await ensureEditableDraft();
    const application = toIdentityApplication(
      await identityDataRequest<IdentityApplicationDto>(IDENTITY_API_PATHS.currentApplication, {
        method: "PUT",
        body: JSON.stringify(toIdentityDraft(form)),
      }),
    );
    hasEditableDraft = application.status === "DRAFT" || application.status === "NEEDS_INFO";
    return application;
  }
}

/**
 * Saves the form as a draft, creating the application on the first save.
 * @throws ApiError `ORG_APP_INVALID_STATE` once submitted or closed
 */
export function saveApplicationDraft(form: ApplicationForm): Promise<OrganizerApplication> {
  return enqueueApplicationWrite(() => saveApplicationDraftInternal(form));
}

/**
 * Submits the application, or the corrections the admin asked for.
 * @throws ApiError `ORG_APP_TAX_CODE_EXISTS`, `ORG_APP_ALREADY_IN_ORGANIZATION`, `ORG_APP_INVALID_STATE`, `ORG_APP_INCOMPLETE`
 */
export function submitApplication(form: ApplicationForm): Promise<OrganizerApplication> {
  return enqueueApplicationWrite(async () => {
    await saveApplicationDraftInternal(form);
    const application = toIdentityApplication(
      await identityDataRequest<IdentityApplicationDto>(IDENTITY_API_PATHS.submitApplication, {
        method: "POST",
        body: JSON.stringify({ contractVersion: form.acceptedContractVersion, contractAccepted: true }),
      }),
    );
    hasEditableDraft = false;
    return application;
  });
}

/** Starts a new application after a rejected or expired one, prefilled from it. */
export function startNewApplication(): Promise<OrganizerApplication> {
  return enqueueApplicationWrite(async () => {
    const application = toIdentityApplication(
      await identityDataRequest<IdentityApplicationDto>(IDENTITY_API_PATHS.organizerApplications, {
        method: "POST",
      }),
    );
    hasEditableDraft = true;
    return application;
  });
}

/** Uploads a legal document or logo; the gateway stores it encrypted and returns its key. */
export function uploadApplicationDocument(
  file: File,
  documentType: "ID_CARD_FRONT" | "ID_CARD_BACK" | "BUSINESS_LICENSE" | "LOGO",
): Promise<DocumentRef> {
  return enqueueApplicationWrite(async () => {
    await ensureEditableDraft();
    const body = new FormData();
    body.append("file", file);
    body.append("documentType", documentType);
    const result = await identityDataRequest<{ documentKey: string; documentType: string }>(
      IDENTITY_API_PATHS.applicationDocuments,
      { method: "POST", body },
    );
    return { key: result.documentKey, fileName: file.name, contentType: file.type };
  });
}

/** Banks a payout account can be opened at. */
export async function fetchBanks(signal?: AbortSignal): Promise<Bank[]> {
  const data = await identityDataRequest<BankDto[]>(IDENTITY_API_PATHS.banks, { signal });
  cachedBanks = data;
  return data;
}

/** Current organizer service contract in the page language. */
export async function fetchOrganizerContract(
  locale: AppLocale,
  signal?: AbortSignal,
): Promise<OrganizerContract> {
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
