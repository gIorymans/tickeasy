import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type { AppLocale } from "@/i18n/routing";
import type {
  ApplicationDto,
  ApplicationFormDto,
  BankDto,
  DocumentRefDto,
  OrganizerContractDto,
} from "@/types/organizer-application";
import { readMockSessionCookie } from "./mock-utils";
import { mockGetCurrentMembership } from "./org-workspace.mock";

/**
 * Organizer application mocks. The application lives in localStorage so a draft survives a reload
 * and submitting moves it through the states the way the gateway would. Pick a scenario on the dev
 * page `/dev/mock`.
 *
 * - SMS code that verifies the phone: `123456`.
 * - Tax code already used by an active organization: `0312345678`.
 */
const STORAGE_KEY = "tickeasy_mock_organizer_application";

export const MOCK_VALID_OTP = "123456";
export const MOCK_TAKEN_TAX_CODE = "0312345678";
const OTP_RESEND_SECONDS = 60;
const REVIEW_WORKING_DAYS = 2;

const EMPTY_FORM: ApplicationFormDto = {
  org_type: "INDIVIDUAL",
  legal_name: "",
  tax_code: "",
  id_card_front: null,
  id_card_back: null,
  household_license: null,
  business_license: null,
  representative_name: "Nguyễn Văn An",
  representative_id_number: "",
  address: "",
  city_code: "",
  contact_email: "nguyen.van.an@example.com",
  phone: "0901234567",
  phone_verified: true,
  bank_code: "",
  bank_account_number: "",
  bank_account_holder: "",
  display_name: "",
  logo: null,
  description: "",
  accepted_contract_version: null,
};

const doc = (key: string, fileName: string, contentType = "image/jpeg"): DocumentRefDto => ({
  key,
  file_name: fileName,
  content_type: contentType,
});

/** A complete business application, the base of every scenario past the draft. */
const FILLED_FORM: ApplicationFormDto = {
  ...EMPTY_FORM,
  org_type: "BUSINESS",
  legal_name: "Công ty TNHH Sự kiện Ánh Dương",
  tax_code: "0316789012",
  id_card_front: doc("mock/cccd-front.jpg", "cccd-mat-truoc.jpg"),
  id_card_back: doc("mock/cccd-back.jpg", "cccd-mat-sau.jpg"),
  business_license: doc("mock/gcn-dkdn.pdf", "giay-chung-nhan-dkdn.pdf", "application/pdf"),
  representative_name: "Nguyễn Văn An",
  representative_id_number: "079090001234",
  address: "12 Nguyễn Huệ, phường Sài Gòn, TP. Hồ Chí Minh",
  phone_verified: true,
  bank_code: "VCB",
  bank_account_number: "0071001234567",
  bank_account_holder: "CONG TY TNHH SU KIEN ANH DUONG",
  display_name: "Sự kiện Ánh Dương",
  description: "Tổ chức hòa nhạc và lễ hội âm nhạc tại TP. Hồ Chí Minh.",
  accepted_contract_version: "2026.1",
};

export type MockApplicationPreset =
  | "none"
  | "draft"
  | "submitted"
  | "reviewing"
  | "needs-info"
  | "approved"
  | "rejected"
  | "expired";

/** Scenarios offered on `/dev/mock`, with what each lets you review. */
export const MOCK_APPLICATION_PRESETS: readonly { preset: MockApplicationPreset; scenario: string }[] = [
  { preset: "none", scenario: "Chưa có hồ sơ, bắt đầu đăng ký" },
  { preset: "draft", scenario: "Nháp đã điền bước 1" },
  { preset: "submitted", scenario: "Chờ duyệt" },
  { preset: "reviewing", scenario: "Đang xem xét" },
  { preset: "needs-info", scenario: "Cần bổ sung 2 mục, còn 9 ngày" },
  { preset: "approved", scenario: "Đã duyệt" },
  { preset: "rejected", scenario: "Từ chối" },
  { preset: "expired", scenario: "Hết hạn bổ sung" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

function addWorkingDays(from: Date, days: number): Date {
  const result = new Date(from);
  let added = 0;
  while (added < days) {
    result.setTime(result.getTime() + DAY_MS);
    const weekday = result.getDay();
    if (weekday !== 0 && weekday !== 6) added += 1;
  }
  return result;
}

function buildPreset(preset: Exclude<MockApplicationPreset, "none">): ApplicationDto {
  const now = Date.now();
  const submittedAt = new Date(now - 3 * DAY_MS);
  const base: ApplicationDto = {
    id: "a3c1e9f0-2b4d-4e6f-8a1c-5d7e9f0b2c4e",
    status: "SUBMITTED",
    form: FILLED_FORM,
    updated_at: submittedAt.toISOString(),
    submitted_at: submittedAt.toISOString(),
    review_due_at: addWorkingDays(submittedAt, REVIEW_WORKING_DAYS).toISOString(),
    correction_due_at: null,
    requested_corrections: [],
    rejection: null,
  };
  switch (preset) {
    case "draft":
      return {
        ...base,
        status: "DRAFT",
        form: {
          ...EMPTY_FORM,
          legal_name: "Nguyễn Văn An",
          tax_code: "8012345678",
          accepted_contract_version: null,
        },
        submitted_at: null,
        review_due_at: null,
        updated_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      };
    case "submitted":
      return {
        ...base,
        submitted_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
        review_due_at: addWorkingDays(new Date(now), REVIEW_WORKING_DAYS).toISOString(),
      };
    case "reviewing":
      return { ...base, status: "REVIEWING" };
    case "needs-info":
      return {
        ...base,
        status: "NEEDS_INFO",
        review_due_at: null,
        correction_due_at: new Date(now + 9 * DAY_MS).toISOString(),
        requested_corrections: [
          {
            field: "idCardBack",
            note: "Ảnh CCCD mặt sau bị lóa ở phần ngày cấp, không đọc được. Chụp lại nơi đủ sáng, không dùng đèn flash.",
          },
          {
            field: "bankAccountHolder",
            note: "Tên chủ tài khoản phải trùng tên pháp lý của doanh nghiệp. Tài khoản hiện tại đứng tên cá nhân.",
          },
        ],
      };
    case "approved":
      return { ...base, status: "APPROVED", review_due_at: null };
    case "rejected":
      return {
        ...base,
        status: "REJECTED",
        review_due_at: null,
        rejection: {
          reason: "Mã số thuế ngừng hoạt động",
          note: "Theo tra cứu của cơ quan thuế ngày 15/10/2026, mã số thuế 0316789012 đã ngừng hoạt động từ 01/09/2026.",
        },
      };
    case "expired":
      return {
        ...base,
        status: "EXPIRED",
        review_due_at: null,
        correction_due_at: new Date(now - DAY_MS).toISOString(),
      };
  }
}

function readStored(): ApplicationDto | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ApplicationDto) : null;
  } catch {
    return null;
  }
}

function store(application: ApplicationDto | null): void {
  if (application) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(application));
  else window.localStorage.removeItem(STORAGE_KEY);
}

/** Writes a scenario for the dev page; "none" removes the application. */
export function applyMockApplicationPreset(preset: MockApplicationPreset): void {
  store(preset === "none" ? null : buildPreset(preset));
}

function requireSession(): void {
  if (!readMockSessionCookie()) {
    throw new ApiError(API_ERROR_CODES.unauthenticated, "No session", 401);
  }
}

/** Only a draft or an application waiting for corrections can change. */
function requireEditable(application: ApplicationDto | null): void {
  if (!application || application.status === "DRAFT" || application.status === "NEEDS_INFO") return;
  if (application.status === "APPROVED") {
    throw new ApiError(API_ERROR_CODES.alreadyOrgMember, "Application already approved", 409);
  }
  throw new ApiError(API_ERROR_CODES.applicationLocked, `Application is ${application.status}`, 409);
}

/** Mock of `GET /api/v1/organizer-applications/current`; null when the account never applied. */
export function mockGetApplication(): ApiResponse<ApplicationDto | null> {
  requireSession();
  return { data: readStored(), meta: {} };
}

/**
 * Mock of `PUT /api/v1/organizer-applications/current` (draft autosave). While NEEDS_INFO only
 * the requested fields change, like the gateway would enforce.
 */
export function mockSaveDraft(form: ApplicationFormDto): ApiResponse<ApplicationDto> {
  requireSession();
  const current = readStored();
  requireEditable(current);
  const now = new Date().toISOString();

  if (!current) {
    const created: ApplicationDto = {
      id: crypto.randomUUID(),
      status: "DRAFT",
      form,
      updated_at: now,
      submitted_at: null,
      review_due_at: null,
      correction_due_at: null,
      requested_corrections: [],
      rejection: null,
    };
    store(created);
    return { data: created, meta: {} };
  }

  let nextForm = form;
  if (current.status === "NEEDS_INFO") {
    const camelToSnake = (key: string) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
    const open = new Set(current.requested_corrections.map((item) => camelToSnake(item.field)));
    nextForm = { ...current.form };
    for (const key of Object.keys(form) as (keyof ApplicationFormDto)[]) {
      if (open.has(key)) Object.assign(nextForm, { [key]: form[key] });
    }
  }
  const saved = { ...current, form: nextForm, updated_at: now };
  store(saved);
  return { data: saved, meta: {} };
}

/** Mock of `POST /api/v1/organizer-applications/current/submit`. */
export function mockSubmitApplication(form: ApplicationFormDto): ApiResponse<ApplicationDto> {
  requireSession();
  // Checked again right before review too (rule 3.1): the applicant may have joined meanwhile.
  if (mockGetCurrentMembership().data) {
    throw new ApiError(API_ERROR_CODES.alreadyOrgMember, "Account already belongs to an organization", 409);
  }
  const saved = mockSaveDraft(form).data;
  if (saved.form.tax_code === MOCK_TAKEN_TAX_CODE) {
    throw new ApiError(API_ERROR_CODES.taxCodeTaken, "Tax code already used", 409);
  }
  if (!saved.form.phone_verified) {
    throw new ApiError(API_ERROR_CODES.phoneNotVerified, "Phone not verified", 422);
  }
  const now = new Date();
  const submitted: ApplicationDto = {
    ...saved,
    status: "SUBMITTED",
    submitted_at: now.toISOString(),
    updated_at: now.toISOString(),
    review_due_at: addWorkingDays(now, REVIEW_WORKING_DAYS).toISOString(),
    correction_due_at: null,
    requested_corrections: [],
  };
  store(submitted);
  return { data: submitted, meta: {} };
}

/** Mock of `POST /api/v1/organizer-applications` after REJECTED or EXPIRED: a new draft, prefilled. */
export function mockStartNewApplication(): ApiResponse<ApplicationDto> {
  requireSession();
  const previous = readStored();
  store(null);
  const form = previous ? { ...previous.form, accepted_contract_version: null } : EMPTY_FORM;
  return mockSaveDraft(form);
}

/** Mock of `POST /api/v1/accounts/me/phone/verification` (sends the SMS code). */
export function mockSendPhoneOtp(): ApiResponse<{ resend_after_seconds: number }> {
  requireSession();
  return { data: { resend_after_seconds: OTP_RESEND_SECONDS }, meta: {} };
}

/** Mock of `POST /api/v1/accounts/me/phone/verification/confirm`. */
export function mockVerifyPhoneOtp(phone: string, code: string): ApiResponse<{ phone: string }> {
  requireSession();
  if (code !== MOCK_VALID_OTP) {
    throw new ApiError(API_ERROR_CODES.otpInvalid, "Wrong or expired code", 422);
  }
  const current = readStored();
  if (current && (current.status === "DRAFT" || current.status === "NEEDS_INFO")) {
    store({ ...current, form: { ...current.form, phone, phone_verified: true } });
  }
  return { data: { phone }, meta: {} };
}

/** Mock of `POST /api/v1/organizer-applications/documents` (encrypted upload, rule 3.1). */
export function mockUploadDocument(file: File): ApiResponse<DocumentRefDto> {
  requireSession();
  return {
    data: { key: `mock/${crypto.randomUUID()}`, file_name: file.name, content_type: file.type },
    meta: {},
  };
}

const BANKS: BankDto[] = [
  { code: "VCB", name: "Vietcombank" },
  { code: "CTG", name: "VietinBank" },
  { code: "BIDV", name: "BIDV" },
  { code: "VBA", name: "Agribank" },
  { code: "TCB", name: "Techcombank" },
  { code: "MB", name: "MB Bank" },
  { code: "ACB", name: "ACB" },
  { code: "VPB", name: "VPBank" },
  { code: "TPB", name: "TPBank" },
  { code: "STB", name: "Sacombank" },
];

/** Mock of `GET /api/v1/banks`. */
export function mockGetBanks(): ApiResponse<BankDto[]> {
  return { data: BANKS, meta: {} };
}

// Clauses summarise docs/02-business/pricing-fee-business.md; the real text is versioned by legal.
const CONTRACT: Record<AppLocale, OrganizerContractDto> = {
  vi: {
    version: "2026.1",
    title: "Hợp đồng dịch vụ ban tổ chức Tickeasy",
    sections: [
      {
        heading: "1. Giữ tiền bán vé",
        body: "Toàn bộ tiền người mua thanh toán được chuyển vào tài khoản của Tickeasy và được giữ cho đến khi sự kiện kết thúc. Tickeasy lập quyết toán sau ngày kết thúc suất diễn cuối cùng và giải ngân doanh thu ròng vào tài khoản nhận tiền của ban tổ chức.",
      },
      {
        heading: "2. Phí nền tảng",
        body: "Ban tổ chức trả phí nền tảng theo tỷ lệ phần trăm trên giá vé. Tỷ lệ được chốt khi sự kiện được duyệt lần đầu và áp dụng cho toàn bộ vé của sự kiện đó. Người mua không phải trả thêm khoản phí nào ngoài giá vé.",
      },
      {
        heading: "3. Phí cổng thanh toán",
        body: "Phí MoMo thu trên mỗi giao dịch thanh toán và hoàn tiền do ban tổ chức chịu, được trừ đúng số thực tế vào doanh thu khi quyết toán.",
      },
      {
        heading: "4. Công nợ khi hủy sự kiện",
        body: "Khi ban tổ chức hủy sự kiện hoặc một suất diễn, người mua được hoàn 100% giá vé và Tickeasy miễn phí nền tảng cho các vé đó. Phí cổng thanh toán của các giao dịch này trở thành công nợ ban tổ chức phải đền bù cho Tickeasy.",
      },
    ],
  },
  en: {
    version: "2026.1",
    title: "Tickeasy organizer service contract",
    sections: [
      {
        heading: "1. Holding ticket revenue",
        body: "All money buyers pay goes to Tickeasy's account and is held until the event ends. Tickeasy prepares the settlement after the last session and pays the net revenue to the organizer's payout account.",
      },
      {
        heading: "2. Platform fee",
        body: "The organizer pays a platform fee as a percentage of the ticket price. The rate is locked when the event is first approved and applies to every ticket of that event. Buyers pay nothing on top of the ticket price.",
      },
      {
        heading: "3. Payment gateway fee",
        body: "The fee MoMo charges on every payment and refund is borne by the organizer and deducted at its actual amount in the settlement.",
      },
      {
        heading: "4. Debt when an event is cancelled",
        body: "When the organizer cancels an event or a session, buyers get a 100% refund and Tickeasy waives the platform fee on those tickets. The gateway fees of those transactions become a debt the organizer owes Tickeasy.",
      },
    ],
  },
};

/** Mock of `GET /api/v1/organizer-contracts/current`. */
export function mockGetContract(locale: AppLocale): ApiResponse<OrganizerContractDto> {
  return { data: CONTRACT[locale], meta: {} };
}
