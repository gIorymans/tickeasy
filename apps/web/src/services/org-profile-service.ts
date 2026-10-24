import { IS_MOCK_API } from "@/config/api";
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES } from "@/config/profile";
import { ApiError } from "@/lib/api/api-error";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import { MOCK_PROFILE_COOKIE, mockConfirmProfileOtp, mockGetOrgProfile, mockGetProfileDocument, mockSaveOrgDisplay, mockSaveProfileFile, mockSendProfileOtp } from "@/mocks/org-profile.mock";
import type { OrgDisplayValues, ProfileSensitiveAction } from "@/types/org-profile";

function requireAdapter() {
  if (!IS_MOCK_API) throw new ApiError("ORG_PROFILE_UNAVAILABLE", "Organization profile Gateway contract is not connected", 503);
}

/** Read the current organization projection; the future adapter must call Gateway exclusively. */
export async function fetchOrgProfile(signal?: AbortSignal) {
  requireAdapter();
  return (await withMockLatency(mockGetOrgProfile, signal, readMockCookie(MOCK_PROFILE_COOKIE) === "loading" ? 8000 : 350)).data;
}

/** Save public display fields, immediately effective on success. */
export async function saveOrgDisplay(values: OrgDisplayValues) {
  requireAdapter();
  return (await withMockLatency(() => mockSaveOrgDisplay(values), undefined, 500)).data;
}

/** Start or resend an actor-bound OTP for a frozen action. */
export async function sendProfileOtp(action: ProfileSensitiveAction) {
  requireAdapter();
  return (await withMockLatency(() => mockSendProfileOtp(action), undefined, 500)).data;
}

/** Verify OTP and apply exactly the action bound to its challenge. */
export async function confirmProfileOtp(id: string, code: string) {
  requireAdapter();
  return (await withMockLatency(() => mockConfirmProfileOtp(id, code), undefined, 500)).data;
}

/** Validate the asset before reading it; mock files stay local to this browser. */
export async function uploadOrgProfileFile(file: File, legal: boolean) {
  requireAdapter();
  if (!AVATAR_MIME_TYPES.includes(file.type) || file.size > AVATAR_MAX_BYTES || !file.size) throw new ApiError("ORG_PROFILE_INVALID", "Invalid file", 422);
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new ApiError("ORG_PROFILE_DOCUMENT", "Cannot read file", 422));
    reader.onerror = () => reject(new ApiError("ORG_PROFILE_DOCUMENT", "Cannot read file", 422));
    reader.readAsDataURL(file);
  });
  const document = (await withMockLatency(() => mockSaveProfileFile(file, dataUrl, legal), undefined, 300)).data;
  return { document, url: dataUrl };
}

/** Lazy, representative-only document content request. */
export async function fetchProfileDocument(key: string, signal?: AbortSignal) {
  requireAdapter();
  return (await withMockLatency(() => mockGetProfileDocument(key), signal)).data;
}
