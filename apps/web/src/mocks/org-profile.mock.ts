import { ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import { orgDisplaySchema, orgLegalSchema } from "@/lib/organization/profile";
import type { OrgDisplayValues, OrgProfileData, ProfileChallenge, ProfileDocument, ProfileMockState, ProfileSensitiveAction } from "@/types/org-profile";
import { mockGetCurrentAccount } from "./session.mock";
import { mockGetCurrentMembership, mockGetOrgEvents } from "./org-workspace.mock";
import { mockGetStaff } from "./org-staff.mock";
import { mockGetOrgSettlements } from "./org-settlements.mock";
import { mockGetContract } from "./organizer-application.mock";
import { readMockCookie } from "./mock-utils";
import { readProfileState, writeProfileState } from "./org-profile-store";

/** Scenarios: loading, empty, error, mutation-error, document-error, eligible, no-managers. */
export const MOCK_PROFILE_COOKIE = "tickeasy_mock_org_profile";
export const PROFILE_MOCK_OTP = "123456";
const CHALLENGE_KEY = "tickeasy.org-profile.otp.v1";
const OTP_LIFETIME_MS = 5 * 60_000;
const OTP_RESEND_SECONDS = 45;
type StoredChallenge = ProfileChallenge & { account_id: string; action: ProfileSensitiveAction; attempts: number; issued_at: number };
const response = <T>(data: T): ApiResponse<T> => ({ data, meta: {} });
function fail(code: string, status = 409): never { throw new ApiError(code, code, status); }

function actor(representative = false) {
  const member = mockGetCurrentMembership().data;
  if (!member || member.role_code !== "ORG_MANAGER" || (representative && !member.is_representative)) fail("ORG_PROFILE_FORBIDDEN", 403);
  return member;
}

function state(): ProfileMockState {
  const existing = readProfileState();
  if (existing) return existing;
  const member = actor();
  const account = mockGetCurrentAccount().data;
  const managers = mockGetStaff().data.members.filter((item) => item.role_code === "ORG_MANAGER");
  const initial: ProfileMockState = {
    initial_account_id: account.id, uploaded_documents: {}, data: {
      id: member.organization.id,
      display: { display_name: member.organization.display_name, logo_key: null, logo_url: null, description: "Tổ chức các chương trình âm nhạc, nghệ thuật và sự kiện văn hóa tại Việt Nam.", contact_email: "lienhe@anhduong.example.com", contact_phone: "0908756321" },
      org_type: "BUSINESS", tax_code: "0317826491",
      legal: { legal_name: "Công ty TNHH Sự kiện Ánh Dương", address: "28 Lê Lợi, phường Sài Gòn, Thành phố Hồ Chí Minh", legal_representative_name: "Nguyễn Văn An", bank_name: "Vietcombank", bank_account_number: "0071001266789", bank_account_holder: "Công ty TNHH Sự kiện Ánh Dương" },
      documents: [
        { key: "mock-business-license", name: "Giấy chứng nhận đăng ký doanh nghiệp (mô phỏng)", content_type: "image/svg+xml" },
        { key: "mock-id-front", name: "CCCD mặt trước (mô phỏng)", content_type: "image/svg+xml" },
        { key: "mock-id-back", name: "CCCD mặt sau (mô phỏng)", content_type: "image/svg+xml" },
      ],
      representative_membership_id: managers.find((item) => item.is_representative)?.id ?? member.membership_id,
      managers, change_request: null, transfer: null, closure: null, updated_at: null,
      closure_conditions: { unfinished_events: 0, unpaid_settlements: 0, unresolved_debt_amount: 0, currency: "VND" },
    },
  };
  writeProfileState(initial);
  return initial;
}

function conditions(): OrgProfileData["closure_conditions"] {
  if (readMockCookie(MOCK_PROFILE_COOKIE) === "eligible") return { unfinished_events: 0, unpaid_settlements: 0, unresolved_debt_amount: 0, currency: "VND" };
  const events = mockGetOrgEvents().data;
  const settlements = mockGetOrgSettlements().data;
  return {
    unfinished_events: events.filter((item) => item.status !== "COMPLETED" && item.status !== "CANCELLED").length,
    unpaid_settlements: settlements.filter((item) => item.status !== "PAID").length,
    unresolved_debt_amount: settlements.reduce((sum, item) => sum + (item.debt && item.debt.status !== "PAID" ? item.debt.amount : 0), 0), currency: "VND",
  };
}

function liveManagers() {
  return mockGetStaff().data.members.filter((item) => item.role_code === "ORG_MANAGER" && item.status === "ACTIVE");
}

/** Read an authorized projection; document contents never reach a non-representative. */
export function mockGetOrgProfile(): ApiResponse<OrgProfileData | null> {
  const member = actor();
  const scenario = readMockCookie(MOCK_PROFILE_COOKIE);
  if (scenario === "error") fail("ORG_PROFILE_UNAVAILABLE", 503);
  if (scenario === "empty") return response(null);
  const data = structuredClone(state().data);
  data.closure_conditions = conditions();
  data.managers = scenario === "no-managers" ? data.managers.filter((item) => item.id === member.membership_id) : liveManagers();
  if (!member.is_representative) data.documents = [];
  return response(data);
}

function requireWritable() {
  if (readMockCookie(MOCK_PROFILE_COOKIE) === "mutation-error") fail("ORG_PROFILE_UNAVAILABLE", 503);
}

/** Display changes take effect immediately; legal fields are absent from this command. */
export function mockSaveOrgDisplay(values: OrgDisplayValues): ApiResponse<OrgDisplayValues> {
  actor(); requireWritable();
  const parsed = orgDisplaySchema.safeParse(values);
  if (!parsed.success) fail("ORG_PROFILE_INVALID", 422);
  const snapshot = structuredClone(state());
  snapshot.data.display = parsed.data;
  snapshot.data.updated_at = new Date().toISOString();
  writeProfileState(snapshot);
  return response(snapshot.data.display);
}

function validateAction(action: ProfileSensitiveAction, data: OrgProfileData) {
  const member = actor(action.type === "accept-transfer" ? false : true);
  if (data.closure) fail("ORG_PROFILE_CONFLICT");
  const transferPending = data.transfer && data.transfer.status !== "COMPLETED";
  if (action.type === "legal") {
    if (data.change_request || transferPending) fail("ORG_PROFILE_CONFLICT");
    if (!orgLegalSchema.safeParse(action.values).success || !action.reason.trim()) fail("ORG_PROFILE_INVALID", 422);
    if (JSON.stringify(action.values) === JSON.stringify(data.legal) && !action.documents.length) fail("ORG_PROFILE_INVALID", 422);
    if (action.documents.some((document) => !state().uploaded_documents[document.key])) fail("ORG_PROFILE_DOCUMENT", 422);
    if ((action.values.legal_name !== data.legal.legal_name || action.values.legal_representative_name !== data.legal.legal_representative_name) && !action.documents.length) fail("ORG_PROFILE_DOCUMENT", 422);
  } else if (action.type === "transfer") {
    if (transferPending || action.target_id === member.membership_id || !liveManagers().some((item) => item.id === action.target_id)) fail("ORG_PROFILE_CONFLICT");
    if (action.includes_legal_change !== !!data.change_request) fail("ORG_PROFILE_INVALID", 422);
  } else if (action.type === "accept-transfer") {
    const transfer = data.transfer;
    if (!transfer || transfer.id !== action.transfer_id || transfer.status !== "AWAITING_RECIPIENT" || transfer.to_membership_id !== member.membership_id) fail("ORG_PROFILE_FORBIDDEN", 403);
    if (!liveManagers().some((item) => item.id === member.membership_id)) fail("ORG_PROFILE_FORBIDDEN", 403);
    if (action.contract_version !== mockGetContract("vi").data.version) fail("ORG_PROFILE_INVALID", 422);
  } else {
    const blockers = conditions();
    if (Object.entries(blockers).some(([key, value]) => key !== "currency" && Number(value) > 0) || data.change_request || transferPending) fail("ORG_PROFILE_BLOCKED");
  }
}

function readChallenge(): StoredChallenge | null {
  try { return JSON.parse(sessionStorage.getItem(CHALLENGE_KEY) ?? "null") as StoredChallenge | null; }
  catch { return fail("ORG_PROFILE_STORAGE", 503); }
}

function saveChallenge(value: StoredChallenge | null) {
  try {
    if (value) sessionStorage.setItem(CHALLENGE_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(CHALLENGE_KEY);
  } catch { fail("ORG_PROFILE_STORAGE", 503); }
}

/** Send a mock email OTP, bound to this actor and immutable action; no email is sent. */
export function mockSendProfileOtp(action: ProfileSensitiveAction): ApiResponse<ProfileChallenge> {
  requireWritable();
  validateAction(action, state().data);
  const account = mockGetCurrentAccount().data;
  const previous = readChallenge();
  if (previous?.account_id === account.id && Date.now() - previous.issued_at < OTP_RESEND_SECONDS * 1000) fail("ORG_PROFILE_OTP_COOLDOWN", 429);
  const challenge: StoredChallenge = { id: crypto.randomUUID(), destination: account.email.replace(/(^.{2}).*(@.*$)/, "$1***$2"), resend_after_seconds: OTP_RESEND_SECONDS, expires_at: new Date(Date.now() + OTP_LIFETIME_MS).toISOString(), account_id: account.id, action: structuredClone(action), attempts: 0, issued_at: Date.now() };
  saveChallenge(challenge);
  return response(challenge);
}

/** Confirm one party only; the receiver must open the request in their own account. */
export function mockConfirmProfileOtp(id: string, code: string): ApiResponse<null> {
  requireWritable();
  const challenge = readChallenge();
  if (!challenge || challenge.id !== id || challenge.account_id !== mockGetCurrentAccount().data.id) fail("ORG_PROFILE_FORBIDDEN", 403);
  if (Date.parse(challenge.expires_at) <= Date.now() || challenge.attempts >= 5) fail("ORG_PROFILE_OTP_EXPIRED", 422);
  if (code !== PROFILE_MOCK_OTP) { challenge.attempts++; saveChallenge(challenge); fail("ORG_PROFILE_OTP_INVALID", 422); }
  const snapshot = structuredClone(state());
  const data = snapshot.data;
  const action = challenge.action;
  validateAction(action, data);
  const now = new Date().toISOString();
  if (action.type === "legal") {
    data.change_request = { id: crypto.randomUUID(), status: "PENDING", values: action.values, document_keys: action.documents.map((item) => item.key), reason: action.reason.trim(), submitted_at: now };
  } else if (action.type === "transfer") {
    data.managers = liveManagers();
    data.transfer = { id: crypto.randomUUID(), from_membership_id: actor(true).membership_id, to_membership_id: action.target_id, status: "AWAITING_RECIPIENT", legal_change_request_id: action.includes_legal_change ? data.change_request?.id ?? null : null, sender_confirmed_at: now, recipient_confirmed_at: null, accepted_contract_version: null, accepted_by_account_id: null };
  } else if (action.type === "accept-transfer" && data.transfer) {
    data.transfer.recipient_confirmed_at = now;
    data.transfer.accepted_contract_version = action.contract_version;
    data.transfer.accepted_by_account_id = mockGetCurrentAccount().data.id;
    data.transfer.status = data.transfer.legal_change_request_id ? "PENDING_APPROVAL" : "COMPLETED";
    if (data.transfer.status === "COMPLETED") data.representative_membership_id = data.transfer.to_membership_id;
  } else if (action.type === "close") data.closure = { id: crypto.randomUUID(), submitted_at: now };
  data.updated_at = now;
  writeProfileState(snapshot);
  saveChallenge(null);
  return response(null);
}

/** Store uploaded mock assets separately from render projections. Never sends files externally. */
export function mockSaveProfileFile(file: File, dataUrl: string, legal: boolean): ApiResponse<ProfileDocument> {
  actor(legal); requireWritable();
  const snapshot = structuredClone(state());
  const document = { key: `mock-profile/${crypto.randomUUID()}`, name: file.name, content_type: file.type };
  snapshot.uploaded_documents[document.key] = dataUrl;
  writeProfileState(snapshot);
  return response(document);
}

/** Fetch contents only on explicit open and recheck the representative's current permission. */
export function mockGetProfileDocument(key: string): ApiResponse<string> {
  actor(true);
  if (readMockCookie(MOCK_PROFILE_COOKIE) === "document-error") fail("ORG_PROFILE_DOCUMENT", 503);
  const snapshot = state();
  if (!snapshot.data.documents.some((item) => item.key === key)) fail("ORG_PROFILE_DOCUMENT", 404);
  const stored = snapshot.uploaded_documents[key];
  if (stored) return response(stored);
  // A text-only synthetic document, never a realistic identity paper or real personal data.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="480"><rect width="720" height="480" fill="white"/><text x="32" y="64" font-family="sans-serif" font-size="24">GIẤY TỜ MÔ PHỎNG</text><text x="32" y="112" font-family="sans-serif" font-size="18">Không chứa dữ liệu định danh thật.</text><text x="32" y="160" font-family="sans-serif" font-size="18">Bản xem phục vụ kiểm tra giao diện hồ sơ tổ chức.</text></svg>';
  return response(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
}
