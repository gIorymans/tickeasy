import type { ApiResponse } from "@/lib/api/types";
import type { SettlementStatus, SystemParametersDto } from "@/types/admin";
import { assertMockSession } from "./session.mock";
import { getSystemParameterValues } from "./system-parameters-store.mock";

/**
 * Mocks behind the shared admin components (ADMIN_TASKS.md TASK 02), shown on the dev page
 * `/admin/dev-components`. Data is generated once per page load around the current time, so SLA
 * deadlines cover every state (due, due soon, overdue).
 */

/** Account id of the mock platform admin (see `admin.mock.ts`), used for "Bạn đang xử lý". */
export const MOCK_CURRENT_ADMIN = { account_id: "2c8e4b17-9f3a-4d6e-b1c5-7a0d3e9f6b42", name: "Lê Hoàng Phương Thảo" };

/** Below this much working time left, an SLA shows as "due soon" (not edited on screen yet). */
const SLA_DUE_SOON_HOURS = 24;

/** Mock of `GET /api/v1/admin/system-parameters`; values come from the screen of TASK 19. */
export function mockGetSystemParameters(): ApiResponse<SystemParametersDto> {
  assertMockSession();
  const values = getSystemParameterValues();
  return {
    data: {
      organizer_application_sla_business_days: values.organizer_application_sla_business_days,
      sla_due_soon_hours: SLA_DUE_SOON_HOURS,
      supplement_deadline_days: values.supplement_deadline_days,
      supplement_reminder_days: values.supplement_reminder_days,
      invitation_expiry_days: values.invitation_expiry_days,
    },
    meta: {},
  };
}

const HOUR_MS = 3_600_000;
const LOAD_TIME = Date.now();

export type AssigneeFilter = "all" | "mine" | "others" | "unassigned";

/** Settlement rows with refunds and a cancelled-event debt, for the money cells. */
export interface SettlementRowDto {
  id: string;
  event_name: string;
  organization_name: string;
  payout_due_at: string;
  refunded_amount: number;
  org_net_amount: number;
  status: SettlementStatus;
}

export const MOCK_SETTLEMENTS: SettlementRowDto[] = [
  {
    id: "5b1e9c27-4d3a-4f86-a2e0-7c9d1b6f3e51",
    event_name: "Đêm nhạc Trịnh Công Sơn - Hát cho quê hương Việt Nam",
    organization_name: "Sân Khấu Việt",
    payout_due_at: "2026-10-24T10:00:00Z",
    refunded_amount: -18_450_000,
    org_net_amount: 1_284_316_500,
    status: "CALCULATED",
  },
  {
    id: "c8a3f15d-2e7b-4c94-b6d1-0f5e8a2c7d63",
    event_name: "Hội thảo chuyển đổi số miền Trung",
    organization_name: "Ariyana Events",
    payout_due_at: "2026-10-21T10:00:00Z",
    refunded_amount: 0,
    org_net_amount: 46_731_200,
    status: "ON_HOLD",
  },
  {
    id: "e2f7b4a9-6c1d-48e3-9a5b-3d8c0e6f1a72",
    event_name: "Giải chạy đêm Cần Thơ 2026",
    organization_name: "Marathon Cửu Long",
    payout_due_at: "2026-10-30T10:00:00Z",
    refunded_amount: -612_000_000,
    org_net_amount: -14_872_300,
    status: "APPROVED",
  },
  {
    id: "17d4c9e2-8b5f-4a36-b0c7-5e2a9f1d8b04",
    event_name: "Phòng trà cuối tuần: Những bản tình ca bất hủ",
    organization_name: "Phòng trà Bến Thành",
    payout_due_at: "2026-10-09T10:00:00Z",
    refunded_amount: -1_250_000,
    org_net_amount: 87_904_750,
    status: "PAID",
  },
  {
    id: "93b6e0f8-1a4c-4d72-8e59-6f3b7c2d0a95",
    event_name: "Liveshow kỷ niệm 20 năm ca hát - Những khúc tình ca còn mãi với thời gian và khán giả Thủ đô",
    organization_name: "Hồ Gươm Live",
    payout_due_at: "2026-10-27T10:00:00Z",
    refunded_amount: -96_300_000,
    org_net_amount: 3_516_282_400,
    status: "PARTIALLY_PAID",
  },
];

/**
 * Audit entry kept by the mock review flows that still have no backend. The audit log on screen
 * reads Identity, so these entries are not displayed.
 */
export interface MockAuditEntry {
  id: string;
  occurred_at: string;
  actor: { account_id: string; name: string } | null;
  action: string;
  note: string | null;
}

/** In-memory audit logs per record, newest first, written by the mock review decisions. */
const AUDIT_LOGS = new Map<string, MockAuditEntry[]>();

/** Starting history of a mock record. */
function seedAuditLog(recordId: string): MockAuditEntry[] {
  // Debts and organizations seed their own history in admin-debts.mock.ts and
  // admin-organizations.mock.ts.
  if (recordId.startsWith("debt-") || recordId.startsWith("org-")) return [];
  if (recordId.startsWith("stl-")) {
    return [
      {
        id: `${recordId}-init`,
        occurred_at: new Date(LOAD_TIME - 3 * 24 * HOUR_MS).toISOString(),
        actor: null,
        action: "Hệ thống tự động kết xuất dữ liệu đối soát kỳ D+3",
        note: "Đối soát tự động từ các giao dịch đơn hàng và lượt quét vé hoàn tất.",
      },
    ];
  }

  const start: MockAuditEntry = {
    id: `${recordId}-1`,
    occurred_at: new Date(LOAD_TIME - 6 * 24 * HOUR_MS).toISOString(),
    actor: null,
    action: "Bắt đầu tính hạn xử lý 2 ngày làm việc",
    note: null,
  };
  return [start];
}

/**
 * Starts the audit log of a record with its own seeded history instead of the review default.
 * Does nothing once the log exists, so entries added during the session are kept.
 */
export function seedMockAuditLog(recordId: string, entries: MockAuditEntry[]): void {
  if (!AUDIT_LOGS.has(recordId)) AUDIT_LOGS.set(recordId, entries);
}

export function auditLogOf(recordId: string): MockAuditEntry[] {
  const existing = AUDIT_LOGS.get(recordId);
  if (existing) return existing;
  const seeded = seedAuditLog(recordId);
  AUDIT_LOGS.set(recordId, seeded);
  return seeded;
}

/** Records an admin action in the mock audit log (the gateway does this on every decision). */
export function appendMockAuditEntry(recordId: string, action: string, note: string | null): void {
  auditLogOf(recordId).unshift({
    id: `${recordId}-${Date.now()}`,
    occurred_at: new Date().toISOString(),
    actor: MOCK_CURRENT_ADMIN,
    action,
    note,
  });
}

/** Review decision of the mock queues (legal changes, event reviews) that still have no backend. */
export type ApplicationDecision =
  | { kind: "claim" }
  | { kind: "release" }
  | { kind: "approve" }
  | { kind: "requestInfo"; fields: string[]; note: string }
  | { kind: "reject"; reasonLabel: string; note: string };
