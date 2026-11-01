import { IDENTITY_API_PATHS, IS_IDENTITY_MOCK } from "@/config/identity";
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES } from "@/config/profile";
import { ApiError } from "@/lib/api/api-error";
import { identityDataRequest } from "@/lib/identity/client";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import {
  MOCK_PROFILE_COOKIE,
  mockConfirmProfileOtp,
  mockGetOrgProfile,
  mockGetProfileDocument,
  mockSaveOrgDisplay,
  mockSaveProfileFile,
  mockSendProfileOtp,
} from "@/mocks/org-profile.mock";
import type { OrgStaffMember } from "@/types/org-staff";
import type {
  OrgDisplayValues,
  OrgProfileData,
  ProfileChallenge,
  ProfileDocument,
  ProfileSensitiveAction,
} from "@/types/org-profile";

interface CurrentOrgDto {
  id: string;
  displayName: string;
  logoKey: string | null;
  logoUrl: string | null;
  description: string | null;
  orgType: "INDIVIDUAL" | "BUSINESS";
  contactEmail: string | null;
  contactPhone: string | null;
  status: string;
  verificationStatus: string;
  createdAt: string;
}

interface OrgLegalProfileDto {
  organizationId: string;
  orgType: "INDIVIDUAL" | "BUSINESS";
  legalName: string;
  taxCode: string;
  address: string | null;
  representativeName: string;
  idCardNumber: string | null;
  bankName: string | null;
  bankAccountNo: string | null;
  bankAccountHolder: string | null;
  documents: Array<{
    documentId: string;
    documentType: string;
    fileName: string;
    fileSize: number;
    contentType: string;
  }>;
}

interface OrgMemberDto {
  membershipId: string;
  accountId: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  roleCode: "ORG_MANAGER" | "EVENT_STAFF" | "CHECKIN_STAFF";
  isRepresentative: boolean;
  status: "ACTIVE" | "IN_ACTIVE";
  joinedAt: string;
  leftAt: string | null;
}

interface OrgChangeRequestDto {
  id: string;
  requestId?: string;
  organizationId: string;
  requestedBy: string;
  requestType: "LEGAL_AND_BANK_CHANGE" | "CLOSURE_REQUEST";
  status: "PENDING" | "REVIEWING" | "APPROVED" | "REJECTED";
  payload: Record<string, unknown>;
  note: string | null;
  createdAt: string;
}

interface PendingTransferDto {
  transferId: string;
  organizationId: string;
  organizationName: string;
  fromAccountId: string;
  fromMembershipId: string;
  fromDisplayName: string;
  fromEmail: string;
  toAccountId: string;
  toMembershipId: string;
  toDisplayName: string;
  toEmail: string;
  status: string;
  includesLegalChange: boolean;
  createdAt: string;
  expiresInSeconds: number;
}

interface ClosureEligibilityDto {
  eligible: boolean;
  reasons: Array<{ code: string; message: string }>;
}

const PENDING_ACTION_STORAGE_KEY = "tickeasy.org-profile.pending-action";

function storePendingAction(id: string, action: ProfileSensitiveAction) {
  try {
    sessionStorage.setItem(PENDING_ACTION_STORAGE_KEY, JSON.stringify({ id, action }));
  } catch {
    // Ignore storage unavailability
  }
}

function retrievePendingAction(id: string): ProfileSensitiveAction | null {
  try {
    const raw = sessionStorage.getItem(PENDING_ACTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { id: string; action: ProfileSensitiveAction };
    if (parsed.id === id) return parsed.action;
  } catch {
    // Ignore parse error
  }
  return null;
}

function clearPendingAction() {
  try {
    sessionStorage.removeItem(PENDING_ACTION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/** Read the current organization projection combining display, legal, members, requests and conditions. */
export async function fetchOrgProfile(signal?: AbortSignal): Promise<OrgProfileData | null> {
  if (IS_IDENTITY_MOCK) {
    return (
      await withMockLatency(
        mockGetOrgProfile,
        signal,
        readMockCookie(MOCK_PROFILE_COOKIE) === "loading" ? 8000 : 350,
      )
    ).data;
  }

  const [org, legal, members, changeRequests, pendingTransfer, closureEligibility] =
    await Promise.all([
      identityDataRequest<CurrentOrgDto>(IDENTITY_API_PATHS.currentOrganization, { signal }),
      identityDataRequest<OrgLegalProfileDto>(IDENTITY_API_PATHS.legalProfile, { signal }),
      identityDataRequest<OrgMemberDto[]>(IDENTITY_API_PATHS.organizationMembers, { signal }),
      identityDataRequest<OrgChangeRequestDto[]>(IDENTITY_API_PATHS.changeRequests, { signal }),
      identityDataRequest<PendingTransferDto | null>(
        IDENTITY_API_PATHS.pendingRepresentativeTransfer,
        { signal },
      ).catch(() => null),
      identityDataRequest<ClosureEligibilityDto>(IDENTITY_API_PATHS.closureEligibility, {
        signal,
      }).catch((cause: unknown) => {
        // If 503 fail-closed or unavailable, report blocked conditions gracefully
        if (cause instanceof ApiError && cause.status === 503) {
          return {
            eligible: false,
            reasons: [
              {
                code: "ORG_CONSTRAINT_CHECK_UNAVAILABLE",
                message: "Cross-service constraints unavailable",
              },
            ],
          };
        }
        return { eligible: false, reasons: [] };
      }),
    ]);

  const repMember = members.find((m) => m.isRepresentative);
  const managers: OrgStaffMember[] = members
    .filter((m) => m.roleCode === "ORG_MANAGER" && m.status === "ACTIVE")
    .map((m) => ({
      id: m.membershipId,
      account_id: m.accountId,
      full_name: m.fullName || null,
      email: m.email,
      role_code: "ORG_MANAGER" as const,
      is_representative: m.isRepresentative,
      event_ids: [],
      status: m.status,
      joined_at: m.joinedAt,
      left_at: m.leftAt,
    }));

  const activeLegalRequest = changeRequests.find(
    (r) =>
      (r.status === "PENDING" || r.status === "REVIEWING") &&
      r.requestType === "LEGAL_AND_BANK_CHANGE",
  );

  const activeClosureRequest = changeRequests.find(
    (r) =>
      (r.status === "PENDING" || r.status === "REVIEWING") &&
      r.requestType === "CLOSURE_REQUEST",
  );

  const hasUnfinishedEvents =
    !closureEligibility.eligible &&
    closureEligibility.reasons.some((r) => r.code === "HAS_UNFINISHED_EVENTS");
  const hasUnsettledPayouts =
    !closureEligibility.eligible &&
    closureEligibility.reasons.some((r) => r.code === "HAS_UNSETTLED_PAYOUTS");
  const hasUnpaidDebts =
    !closureEligibility.eligible &&
    closureEligibility.reasons.some((r) => r.code === "HAS_UNPAID_DEBTS");

  return {
    id: org.id,
    display: {
      display_name: org.displayName,
      description: org.description,
      contact_email: org.contactEmail,
      contact_phone: org.contactPhone,
      logo_key: org.logoKey,
      logo_url: org.logoUrl,
    },
    org_type: org.orgType,
    tax_code: legal.taxCode,
    legal: {
      legal_name: legal.legalName,
      address: legal.address,
      legal_representative_name: legal.representativeName,
      bank_name: legal.bankName,
      bank_account_number: legal.bankAccountNo,
      bank_account_holder: legal.bankAccountHolder,
    },
    documents: (legal.documents ?? []).map((doc) => ({
      key: doc.documentId,
      name: doc.fileName,
      content_type: doc.contentType,
    })),
    representative_membership_id: repMember?.membershipId ?? "",
    managers,
    change_request: activeLegalRequest
      ? {
          id: activeLegalRequest.id ?? activeLegalRequest.requestId ?? "",
          status: "PENDING",
          values: {
            legal_name: (activeLegalRequest.payload?.legalName as string) ?? "",
            address: (activeLegalRequest.payload?.address as string) ?? null,
            legal_representative_name:
              (activeLegalRequest.payload?.legalRepresentativeName as string) ?? "",
            bank_name: (activeLegalRequest.payload?.bankName as string) ?? null,
            bank_account_number: (activeLegalRequest.payload?.bankAccountNo as string) ?? null,
            bank_account_holder:
              (activeLegalRequest.payload?.bankAccountHolder as string) ?? null,
          },
          document_keys: Array.isArray(activeLegalRequest.payload?.supportingDocumentKeys)
            ? (activeLegalRequest.payload.supportingDocumentKeys as string[])
            : [],
          reason: (activeLegalRequest.payload?.reason as string) ?? "",
          submitted_at: activeLegalRequest.createdAt,
        }
      : null,
    transfer: pendingTransfer
      ? {
          id: pendingTransfer.transferId,
          from_membership_id: pendingTransfer.fromMembershipId,
          to_membership_id: pendingTransfer.toMembershipId,
          status: "AWAITING_RECIPIENT",
          legal_change_request_id: pendingTransfer.includesLegalChange ? "pending-legal" : null,
          sender_confirmed_at: pendingTransfer.createdAt,
          recipient_confirmed_at: null,
          accepted_contract_version: null,
          accepted_by_account_id: null,
        }
      : null,
    closure: activeClosureRequest
      ? {
          id: activeClosureRequest.id ?? activeClosureRequest.requestId ?? "",
          submitted_at: activeClosureRequest.createdAt,
        }
      : null,
    closure_conditions: {
      unfinished_events: hasUnfinishedEvents ? 1 : 0,
      unpaid_settlements: hasUnsettledPayouts ? 1 : 0,
      unresolved_debt_amount: hasUnpaidDebts ? 1 : 0,
      currency: "VND",
    },
    updated_at: org.createdAt,
  };
}

/** Save public display fields, immediately effective on success. */
export async function saveOrgDisplay(values: OrgDisplayValues): Promise<OrgDisplayValues> {
  if (IS_IDENTITY_MOCK) {
    return (await withMockLatency(() => mockSaveOrgDisplay(values), undefined, 500)).data;
  }

  const payload = {
    displayName: values.display_name,
    logoKey: values.logo_key,
    description: values.description,
    contactEmail: values.contact_email,
    contactPhone: values.contact_phone,
  };

  const response = await identityDataRequest<CurrentOrgDto>(
    IDENTITY_API_PATHS.currentOrganization,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );

  return {
    display_name: response.displayName,
    description: response.description,
    contact_email: response.contactEmail,
    contact_phone: response.contactPhone,
    logo_key: response.logoKey,
    logo_url: response.logoUrl,
  };
}

/** Start or resend an actor-bound OTP for a sensitive profile action. */
export async function sendProfileOtp(
  action: ProfileSensitiveAction,
): Promise<ProfileChallenge> {
  if (IS_IDENTITY_MOCK) {
    return (await withMockLatency(() => mockSendProfileOtp(action), undefined, 500)).data;
  }

  if (action.type === "legal") {
    const verification = await identityDataRequest<{
      verificationId: string;
      channel: string;
      action: string;
      expiresInSeconds: number;
    }>(IDENTITY_API_PATHS.verifications, {
      method: "POST",
      body: JSON.stringify({ channel: "EMAIL", action: "LEGAL_CHANGE" }),
    });

    storePendingAction(verification.verificationId, action);
    return {
      id: verification.verificationId,
      destination: "email",
      resend_after_seconds: 45,
      expires_at: new Date(Date.now() + verification.expiresInSeconds * 1000).toISOString(),
    };
  }

  if (action.type === "transfer") {
    const verification = await identityDataRequest<{
      verificationId: string;
      channel: string;
      action: string;
      expiresInSeconds: number;
    }>(IDENTITY_API_PATHS.verifications, {
      method: "POST",
      body: JSON.stringify({ channel: "EMAIL", action: "REPRESENTATIVE_TRANSFER" }),
    });

    storePendingAction(verification.verificationId, action);
    return {
      id: verification.verificationId,
      destination: "email",
      resend_after_seconds: 45,
      expires_at: new Date(Date.now() + verification.expiresInSeconds * 1000).toISOString(),
    };
  }

  if (action.type === "accept-transfer") {
    storePendingAction(action.transfer_id, action);
    return {
      id: action.transfer_id,
      destination: "email",
      resend_after_seconds: 45,
      expires_at: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
    };
  }

  // action.type === "close"
  storePendingAction("closure-challenge", action);
  return {
    id: "closure-challenge",
    destination: "email",
    resend_after_seconds: 45,
    expires_at: new Date(Date.now() + 300 * 1000).toISOString(),
  };
}

/** Verify OTP and apply the exact sensitive action bound to its challenge. */
export async function confirmProfileOtp(id: string, code: string): Promise<null> {
  if (IS_IDENTITY_MOCK) {
    return (await withMockLatency(() => mockConfirmProfileOtp(id, code), undefined, 500)).data;
  }

  const action = retrievePendingAction(id);
  if (!action) {
    throw new ApiError("ORG_PROFILE_CONFLICT", "Phiên xác thực không tồn tại hoặc đã hết hạn", 409);
  }

  try {
    if (action.type === "legal") {
      const confirmation = await identityDataRequest<{
        verificationToken: string;
        action: string;
        expiresInSeconds: number;
      }>(`${IDENTITY_API_PATHS.verifications}/${encodeURIComponent(id)}/confirmation`, {
        method: "POST",
        body: JSON.stringify({ otp: code }),
      });

      await identityDataRequest(IDENTITY_API_PATHS.changeRequests, {
        method: "POST",
        body: JSON.stringify({
          verificationToken: confirmation.verificationToken,
          legalName: action.values.legal_name,
          address: action.values.address,
          legalRepresentativeName: action.values.legal_representative_name,
          bankName: action.values.bank_name,
          bankAccountNo: action.values.bank_account_number,
          bankAccountHolder: action.values.bank_account_holder,
          supportingDocumentKeys: action.documents.map((d) => d.key),
          reason: action.reason,
        }),
      });
      return null;
    }

    if (action.type === "transfer") {
      const confirmation = await identityDataRequest<{
        verificationToken: string;
        action: string;
        expiresInSeconds: number;
      }>(`${IDENTITY_API_PATHS.verifications}/${encodeURIComponent(id)}/confirmation`, {
        method: "POST",
        body: JSON.stringify({ otp: code }),
      });

      await identityDataRequest(IDENTITY_API_PATHS.representativeTransfers, {
        method: "POST",
        body: JSON.stringify({
          verificationToken: confirmation.verificationToken,
          targetMemberId: action.target_id,
          legalChangePayload: null,
        }),
      });
      return null;
    }

    if (action.type === "accept-transfer") {
      await identityDataRequest(
        `${IDENTITY_API_PATHS.representativeTransfers}/${encodeURIComponent(id)}/acceptance`,
        {
          method: "POST",
          body: JSON.stringify({
            otp: code,
            contractVersion: action.contract_version,
            contractAccepted: true,
          }),
        },
      );
      return null;
    }

    // action.type === "close"
    await requestOrgClosure();
    return null;
  } finally {
    clearPendingAction();
  }
}

/** Submit an organization closure request by the representative. */
export async function requestOrgClosure(
  reason?: string,
): Promise<{ requestId: string; organizationId: string; status: string }> {
  if (IS_IDENTITY_MOCK) {
    await confirmProfileOtp("closure-challenge", "123456");
    return {
      requestId: "mock-closure",
      organizationId: "mock-org",
      status: "PENDING",
    };
  }

  return identityDataRequest<{ requestId: string; organizationId: string; status: string }>(
    IDENTITY_API_PATHS.closureRequests,
    {
      method: "POST",
      body: JSON.stringify({ reason: reason?.trim() || "" }),
    },
  );
}

/** Upload a logo or legal supporting document for the organization. */
export async function uploadOrgProfileFile(
  file: File,
  legal: boolean,
): Promise<{ document: ProfileDocument; url: string }> {
  if (IS_IDENTITY_MOCK) {
    if (!AVATAR_MIME_TYPES.includes(file.type) || file.size > AVATAR_MAX_BYTES || !file.size) {
      throw new ApiError("ORG_PROFILE_INVALID", "Invalid file", 422);
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        typeof reader.result === "string"
          ? resolve(reader.result)
          : reject(new ApiError("ORG_PROFILE_DOCUMENT", "Cannot read file", 422));
      reader.onerror = () => reject(new ApiError("ORG_PROFILE_DOCUMENT", "Cannot read file", 422));
      reader.readAsDataURL(file);
    });
    const document = (await withMockLatency(() => mockSaveProfileFile(file, dataUrl, legal), undefined, 300)).data;
    return { document, url: dataUrl };
  }

  const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
  if (file.size > MAX_DOCUMENT_BYTES || !file.size) {
    throw new ApiError("ORG_PROFILE_INVALID", "Dung lượng tệp vượt quá 10MB", 422);
  }

  const formData = new FormData();
  formData.append("file", file);
  const docType = legal ? "SUPPORTING_DOCUMENT" : "LOGO";
  const endpoint = `${IDENTITY_API_PATHS.organizationDocuments}?documentType=${docType}`;

  const result = await identityDataRequest<{
    documentKey: string;
    documentType: string;
  }>(endpoint, {
    method: "POST",
    body: formData,
  });

  const previewUrl = URL.createObjectURL(file);
  return {
    document: {
      key: result.documentKey,
      name: file.name,
      content_type: file.type,
    },
    url: previewUrl,
  };
}

/** Lazy, representative-only document presigned download URL request. */
export async function fetchProfileDocument(
  key: string,
  signal?: AbortSignal,
): Promise<string> {
  if (IS_IDENTITY_MOCK) {
    return (await withMockLatency(() => mockGetProfileDocument(key), signal)).data;
  }

  const result = await identityDataRequest<{
    documentId: string;
    downloadUrl: string;
    expiresAt: string;
  }>(`${IDENTITY_API_PATHS.organizationDocuments}/${encodeURIComponent(key)}`, {
    signal,
  });

  return result.downloadUrl;
}
