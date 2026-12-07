import type { AccountStatus } from "./account";
import type { OrgRoleCode } from "./organization";
import type { AdminQueueKey } from "@/config/admin-routes";
import type { OrgSeatTemplate } from "@/lib/organization/seat-template";
import type {
  ApproveChangeRequestDto,
  CatalogSystemParametersResponseDto,
  ContentRemovalRequestDto,
  ContentRemovalResponseDto,
  ContentRemovalTargetField,
  CreateEventChangeRequestDto,
  EventChangeRequestResponseDto,
  EventChangeRequestStatus,
  FieldDiffResponseDto,
  LocalizedTextDto,
  RejectChangeRequestDto,
  SalesPauseRequestDto,
  SalesPauseStateResponseDto,
  UpdateCatalogSystemParametersRequestDto,
} from "./catalog";

export type {
  ApproveChangeRequestDto,
  CatalogSystemParametersResponseDto,
  ContentRemovalRequestDto,
  ContentRemovalResponseDto,
  ContentRemovalTargetField,
  CreateEventChangeRequestDto,
  EventChangeRequestResponseDto,
  EventChangeRequestStatus,
  FieldDiffResponseDto,
  RejectChangeRequestDto,
  SalesPauseRequestDto,
  SalesPauseStateResponseDto,
  UpdateCatalogSystemParametersRequestDto,
};


/** Platform role code from identity `roles.code` (scope `PLATFORM`). */
export type PlatformRoleCode = "PLATFORM_ADMIN";

/** Identity `PlatformStaffResponse` of `GET /api/v1/platform-staff/me`. */
export interface PlatformStaffDto {
  accountId: string;
  email: string;
  displayName: string | null;
  fullName: string | null;
  /** Platform roles, oldest assignment first. */
  roles: { code: PlatformRoleCode; name: string; assignedAt: string }[];
  /** Distinct permission codes of all platform roles, sorted. */
  permissions: string[];
}

/** Signed-in platform admin as used by the UI. */
export interface PlatformStaff {
  accountId: string;
  email: string;
  /** Display name, full name or email, whichever is set first. */
  name: string;
  roleCode: PlatformRoleCode;
}

/**
 * Identity `QueueCount`: `pending` waits for a decision (claimed or not), `unclaimed` has no
 * reviewer yet and `overdue` is past the review SLA.
 */
export interface QueueCountDto {
  pending: number;
  unclaimed: number;
  overdue: number;
}

/** Identity `AdminQueueCountsResponse` of `GET /api/v1/admin/queue-counts`. */
export interface QueueCountsDto {
  organizerApplications: QueueCountDto;
  organizationChangeRequests: QueueCountDto;
  slaBusinessDays: number;
}

/** Pending and overdue items of one review queue, as shown in the sidebar. */
export interface QueueCount {
  pending: number;
  overdue: number;
}

/**
 * Counts per sidebar queue. Event reviews belong to Catalog, which has no count endpoint, so their
 * count comes from its submission queue totals and carries no overdue figure.
 */
export type QueueCounts = Partial<Record<AdminQueueKey, QueueCount>>;

/** Identity `AdminSearchResponse` of `GET /api/v1/admin/search`, at most `limit` items per type. */
export interface AdminSearchDto {
  users: {
    id: string;
    email: string;
    displayName: string | null;
    fullName: string | null;
    status: AccountStatus | "LOCKED" | "DELETED";
  }[];
  /** Submitted organizer applications and organizations; both share the same id. */
  organizations: {
    id: string;
    legalName: string | null;
    displayName: string | null;
    taxCode: string | null;
    orgType: "INDIVIDUAL" | "BUSINESS" | null;
    verificationStatus: OrganizerApplicationStatus;
    status: string;
    submittedAt: string | null;
  }[];
  /** Filled only when the term is the exact id of a change request. */
  organizationChangeRequests: {
    id: string;
    organizationId: string;
    organizationName: string | null;
    requestType: "LEGAL_AND_BANK_CHANGE" | "CLOSURE_REQUEST";
    status: string;
    createdAt: string;
  }[];
}

export type AdminSearchResultType = "users" | "organizations" | "legalChanges";

/** One labelled detail line of a search result; `isCode` renders it in `code-md`. */
export interface AdminSearchDetail {
  label: "email" | "taxCode" | "organization" | "recordCode";
  value: string;
  isCode: boolean;
}

/** One search result, ready to render and link. */
export interface AdminSearchResult {
  /** Unique across groups: `<type>:<id>`. */
  id: string;
  type: AdminSearchResultType;
  title: string;
  titleIsCode: boolean;
  details: AdminSearchDetail[];
  /** Locale-free admin path opened by the result. */
  href: string;
}

export interface AdminSearchGroup {
  id: AdminSearchResultType;
  items: AdminSearchResult[];
}

/**
 * Groups of the system parameters screen. Each service owns its groups: Identity `review`,
 * Catalog `finance` and `operations`, Analytics `settlement` (business rule 7.2).
 */
/** SLA settings the review queues read (Identity `review` group plus the "due soon" threshold). */
export interface SystemParameters {
  applicationSlaBusinessDays: number;
  slaDueSoonHours: number;
}

export type SystemParameterGroup = "REVIEW" | "FINANCE" | "OPERATIONS" | "SETTLEMENT";

/** Every value the system parameters screen edits; keys are the services' camelCase keys. */
export interface SystemParameterValuesDto {
  /** Identity `review`: working days to process an organizer application. */
  organizerApplicationSlaBusinessDays: number;
  /** Identity `review`: days an organizer has to complete a returned application. */
  supplementDeadlineDays: number;
  /** Identity `review`: days before that deadline when the reminder is sent. */
  supplementReminderDays: number;
  /** Identity `review`: days a staff invitation stays valid. */
  invitationExpiryDays: number;
  /** Catalog `finance`: highest refund in basis points (8000 = 80%). */
  buyerCancellationMaxRefundRateBp: number;
  /** Catalog `operations`: seconds a hold is kept before it expires. */
  reservationTtlSeconds: number;
  /** Catalog `operations`: tickets one order may hold by default. */
  maxTicketsPerOrderDefault: number;
  /** Catalog `operations`: buyers in the waiting room before it opens. */
  waitingRoomThreshold: number;
  /** Catalog `operations`: minutes before the session when check-in opens. */
  checkinWindowBeforeMinutes: number;
  /** Catalog `operations`: minutes after the session when check-in closes. */
  checkinWindowAfterMinutes: number;
  /** Catalog `operations`: business days to review an event submission. */
  eventReviewSlaBusinessDays: number;
  /** Analytics `settlement`: business days after the settlement is created when the reminder is sent. */
  settlementReminderBusinessDays: number;
  /** Analytics `settlement`: business days after the event ends by which the payout must be made. */
  payoutDeadlineBusinessDays: number;
}

export type SystemParameterKey = keyof SystemParameterValuesDto;

/** Actor of a system parameter change; only Identity resolves a display name so far. */
export interface SystemParameterActorDto {
  accountId: string;
  name: string | null;
}

/** BE `SystemParameterGroupResponse` of `GET /api/v1/admin/system-parameters/{group}`. */
export interface SystemParameterGroupApiDto {
  group: string;
  values: Record<string, number>;
  updatedAt: string | null;
  updatedBy: SystemParameterActorDto | null;
}

/** BE `SystemParameterChangeResponse`, one row of `GET .../{group}/history`. */
export interface SystemParameterChangeApiDto {
  id: string;
  group: string;
  key: string;
  previousValue: number | null;
  newValue: number | null;
  occurredAt: string;
  actor: SystemParameterActorDto | null;
}

/** Who saved a group last, and when; both null while the group still holds its defaults. */
export interface SystemParameterGroupMetaDto {
  updated_at: string | null;
  updated_by: { account_id: string; name: string | null } | null;
}

export interface SystemParameterHistoryEntryDto {
  id: string;
  group: SystemParameterGroup;
  key: SystemParameterKey;
  previous: number | null;
  next: number | null;
  occurred_at: string;
  actor: { name: string | null } | null;
}

export interface SystemParametersOverviewDto {
  values: SystemParameterValuesDto;
  groups: Record<SystemParameterGroup, SystemParameterGroupMetaDto>;
  /** Newest first. */
  history: SystemParameterHistoryEntryDto[];
}

/** Values of one group saved together. */
export interface SystemParameterChangesInput {
  group: SystemParameterGroup;
  values: Partial<SystemParameterValuesDto>;
}

/**
 * Organizer application status (business rule 3.3). Not yet in docs/07-databases; codes chosen
 * after the business names: Nháp, Chờ duyệt, Đang xem xét, Cần bổ sung, Đã duyệt, Từ chối, Hết hạn.
 */
export type OrganizerApplicationStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "REVIEWING"
  | "NEEDS_INFO"
  | "APPROVED"
  | "REJECTED"
  | "EXPIRED";

/** Settlement status from analytics `settlements.status`. */
export type SettlementStatus =
  | "CALCULATED"
  | "ON_HOLD"
  | "APPROVED"
  | "PARTIALLY_PAID"
  | "PAID"
  | "CANCELLED";

export type SettlementSortKey =
  | "payoutDueAt"
  | "dMilestone"
  | "netRevenue"
  | "debtAmount"
  | "eventName"
  | "organizerName";

export interface SettlementRowDto {
  id: string;
  settlement_number: string;
  event_id: string;
  event_name: string;
  organizer_id: string;
  organizer_name: string;
  /** Milestone D: end of the last session not cancelled; null when every session was cancelled. */
  last_session_ends_at: string | null;
  payout_due_at: string;
  gross_revenue: number;
  net_revenue: number;
  debt_amount: number;
  status: SettlementStatus;
  hold_reason?: string | null;
  paid_amount?: number;
  payout_amount?: number;
  has_pending_bank_change?: boolean;
  bank_account_info?: {
    bank_name: string;
    account_number: string;
    account_holder: string;
  };
  created_at: string;
}

export interface SettlementListMeta {
  total: number;
  counts_by_status: Record<SettlementStatus, number>;
  near_payout_due_count: number;
}

export interface SettlementListQuery {
  status: SettlementStatus;
  keyword?: string;
  organizer?: string | null;
  event?: string | null;
  dMilestone?: string | null;
  nearPayoutDue?: boolean;
  sort: SettlementSortKey;
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
}

export interface ConfirmPayoutPayload {
  amount: number;
  referenceCode: string;
  transferredAt: string;
  /** Optional bank transfer proof: PNG, JPEG or PDF of at most 10 MB. */
  proof?: File | null;
  note?: string | null;
}

/** Detail item for ticket class breakdown in settlement (TASK 11). */
/**
 * One gross ticket sales line. Analytics splits sales by ticket class only when the split adds up
 * to the gross; otherwise the line covers every class of a session and has no name, quantity or
 * unit price.
 */
export interface SettlementTicketClassBreakdownDto {
  id: string;
  name: string | null;
  session_name: string | null;
  quantity_sold: number | null;
  unit_price: number | null;
  total_amount: number;
}

/** Accounting ledger breakdown lines for settlement (TASK 11). */
export interface SettlementLedgerDto {
  gross_revenue: number;
  /** Organizer-funded discount (subtracted, negative). */
  organizer_discount: number;
  /** Platform-funded discount subsidy (added back to organizer). */
  platform_discount_subsidy: number;
  /** Platform fee (subtracted). */
  platform_fee: number;
  platform_fee_percent?: number;
  /** Payment gateway fee for collection and refunds (subtracted). */
  payment_gateway_fee: number;
  /** Amount refunded to buyers (subtracted). */
  refund_amount_to_buyers: number;
  /** Organizer share from non-refundable portion of cancelled/refunded tickets (added). */
  organizer_refund_share: number;
  /** Debt from event cancellation (subtracted if any). */
  event_cancellation_debt: number;
  /** Manual adjustments from dispute or reconciliation (can be positive or negative). */
  adjustments: number;
  adjustment_reason?: string | null;
  /** Final net revenue payable to organizer. */
  net_revenue: number;
}

/** Record of one payout disbursement to organizer bank account (TASK 11). */
export interface SettlementPayoutRecordDto {
  id: string;
  amount: number;
  recipient_account: {
    bank_name: string;
    account_number: string;
    account_holder: string;
  };
  reference_code: string;
  transferred_at: string;
  created_by: { account_id: string; name: string };
  document_url?: string | null;
  note?: string | null;
}

/** Full settlement detail payload (TASK 11). */
export interface SettlementDetailDto extends SettlementRowDto {
  ledger: SettlementLedgerDto;
  ticket_classes: SettlementTicketClassBreakdownDto[];
  pending_bank_change_id?: string | null;
  /** True when open payout account changes could not be read, so a payout must wait. */
  bank_change_check_failed?: boolean;
  payouts: SettlementPayoutRecordDto[];
  accountant_notes?: string | null;
  accountant_notes_updated_at?: string | null;
  accountant_notes_updated_by?: { account_id: string; name: string } | null;
  held_at?: string | null;
  held_by?: { account_id: string; name: string } | null;
  approved_at?: string | null;
  approved_by?: { account_id: string; name: string } | null;
}

/** Debt status for organizer receivables (TASK 12). */
export type DebtStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";

/** Reason for debt incurred (e.g. refund gateway fee compensation on cancellation, adjustments, etc.) (TASK 12). */
export type DebtReasonType = "EVENT_CANCELLATION" | "ADJUSTMENT" | "OTHER";

export type DebtReason = DebtReasonType;

/** Sortable column keys in debt list (TASK 12). */
export type DebtSortKey =
  | "createdAt"
  | "incurredAt"
  | "amount"
  | "paidAmount"
  | "remainingAmount"
  | "organizerName"
  | "eventName";

/** Record of one repayment made by the organizer against a debt (TASK 12). */
export interface DebtPaymentRecordDto {
  id: string;
  debt_id: string;
  installment_no?: number;
  amount: number;
  reference_code: string;
  paid_at: string;
  transferred_at?: string;
  recorded_by: { account_id: string; name: string };
  note?: string | null;
  document_url?: string | null;
  created_at: string;
  status?: "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED";
  verified_at?: string | null;
  rejected_reason?: string | null;
}

/** One row in the debts table (TASK 12). */
export interface DebtRowDto {
  id: string;
  debt_code: string;
  organizer_id: string;
  organizer_name: string;
  event_id: string;
  event_name: string;
  settlement_id?: string | null;
  settlement_number?: string | null;
  reason_type: DebtReasonType;
  reason_detail?: string | null;
  amount: number;
  original_amount?: number;
  paid_amount: number;
  remaining_amount: number;
  status: DebtStatus;
  incurred_at: string;
  created_at: string;
}

/** Debt detail with payment records and links (TASK 12). */
export interface DebtDetailDto extends DebtRowDto {
  payments: DebtPaymentRecordDto[];
  cancellation_note?: string | null;
  cancelled_at?: string | null;
  cancelled_by?: { account_id: string; name: string } | null;
}

/** List response metadata with counts and total uncollected debt (TASK 12). */
export interface DebtListMeta {
  total: number;
  page: number;
  page_size: number;
  has_next: boolean;
  counts_by_status: Record<DebtStatus, number>;
  total_uncollected_amount: number;
}

/** Query parameters for the admin debts list. */
export interface DebtListQuery {
  status: DebtStatus;
  keyword?: string;
  reason?: string | null;
  reasonType?: DebtReasonType | null;
  organizer?: string | null;
  sort?: DebtSortKey;
  direction?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

/** Payload for recording an organizer debt payment. */
export interface RecordDebtPaymentPayload {
  amount: number;
  reference_code: string;
  paid_at?: string;
  note?: string | null;
  document_url?: string | null;
  proof?: File;
}


/** Identity verification status of a submitted organizer application (`organizations.verification_status`). */
export type OrganizerApplicationStatusDto = "PENDING" | "REVIEWING" | "NEED_INFO" | "APPROVED" | "REJECTED" | "EXPIRED";

/** Catalog of reasons an application can be rejected (Identity `OrganizerApplicationRejectionReason`). */
export type OrganizerApplicationRejectionReason =
  | "TAX_CODE_INVALID"
  | "FORGED_DOCUMENT"
  | "RISK_CRITERIA"
  | "IMPERSONATION"
  | "OTHER";

/** Application field a reviewer can ask the applicant to fix (Identity `SUPPLEMENTABLE_FIELDS`). */
export type OrganizerApplicationSupplementField =
  | "displayName"
  | "orgType"
  | "description"
  | "legalName"
  | "taxCode"
  | "address"
  | "cityCode"
  | "legalRepresentativeName"
  | "idCardNumber"
  | "bankCode"
  | "bankName"
  | "bankAccountNo"
  | "bankAccountHolder"
  | "contactEmail"
  | "contactPhone"
  | "idCardFrontKey"
  | "idCardBackKey"
  | "businessLicenseKey"
  | "logoKey";

/** Identity `Reviewer`: a platform staff member; `name` is null when the account has gone. */
export interface AdminReviewerDto {
  accountId: string;
  name: string | null;
}

/**
 * Identity `AdminOrganizerApplicationSummaryResponse`: a queue row of
 * `GET /api/v1/admin/organizer-applications`, also returned by every review action.
 */
export interface AdminOrganizerApplicationSummaryDto {
  id: string;
  status: OrganizerApplicationStatusDto;
  orgType: OrganizationType | null;
  legalName: string | null;
  displayName: string | null;
  taxCode: string | null;
  contactEmail: string | null;
  submittedAt: string | null;
  /** Null unless the application is PENDING or REVIEWING. */
  slaDueAt: string | null;
  overdue: boolean;
  assignee: AdminReviewerDto | null;
  claimedAt: string | null;
  /** Staff member who made the latest decision; on an open application, the one who asked for a supplement. */
  lastReviewer: AdminReviewerDto | null;
  supplementDeadlineAt: string | null;
  updatedAt: string | null;
}

/** Identity `AdminOrganizerApplicationDetailResponse` of `GET /api/v1/admin/organizer-applications/{id}`. */
export interface AdminOrganizerApplicationDetailDto {
  id: string;
  status: OrganizerApplicationStatusDto;
  organizationStatus: string;
  orgType: OrganizationType | null;
  displayName: string | null;
  description: string | null;
  /** Short-lived link to the public logo, null when none was uploaded. */
  logoUrl?: string | null;
  legalName: string | null;
  taxCode: string | null;
  address: string | null;
  cityCode: string | null;
  legalRepresentativeName: string | null;
  idCardNumber: string | null;
  bankCode: string | null;
  bankName: string | null;
  bankAccountNo: string | null;
  bankAccountHolder: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  documentTypes: string[];
  contractVersion: string | null;
  contractAcceptedAt: string | null;
  applicant: {
    accountId: string;
    email: string;
    fullName: string | null;
    displayName: string | null;
    phone: string | null;
    status: string;
  } | null;
  submittedAt: string | null;
  slaDueAt: string | null;
  overdue: boolean;
  assignee: AdminReviewerDto | null;
  claimedAt: string | null;
  supplementFields: OrganizerApplicationSupplementField[] | null;
  supplementDeadlineAt: string | null;
  verificationNote: string | null;
  rejectionReason: OrganizerApplicationRejectionReason | null;
  lastReviewer: AdminReviewerDto | null;
  lastReviewedAt: string | null;
  createdAt: string;
  updatedAt: string | null;
}

/** Staff member shown on review screens. */
export interface AdminReviewer {
  accountId: string;
  /** Display name, or the account id when the name is unknown. */
  name: string;
}

/** One row of the organizer application queue as the admin UI shows it. */
export interface OrganizerApplicationRow {
  id: string;
  status: Exclude<OrganizerApplicationStatus, "DRAFT">;
  orgType: OrganizationType | null;
  legalName: string;
  displayName: string | null;
  taxCode: string | null;
  contactEmail: string | null;
  submittedAt: string | null;
  slaDueAt: string | null;
  assignee: AdminReviewer | null;
  /** Staff member of the latest decision. */
  lastReviewer: AdminReviewer | null;
  /** An open application that already went through a supplement round. */
  isResubmission: boolean;
  supplementDeadlineAt: string | null;
}

/** A submitted organizer application on the review screen. */
export interface OrganizerApplicationDetail extends OrganizerApplicationRow {
  description: string | null;
  logoUrl: string | null;
  address: string | null;
  cityCode: string | null;
  legalRepresentativeName: string | null;
  /** Masked by Identity; only the last digits are readable. */
  idCardNumber: string | null;
  bankName: string | null;
  bankAccountNo: string | null;
  bankAccountHolder: string | null;
  contactPhone: string | null;
  contractVersion: string | null;
  contractAcceptedAt: string | null;
  applicant: AdminOrganizerApplicationDetailDto["applicant"];
  supplementFields: OrganizerApplicationSupplementField[];
  verificationNote: string | null;
  rejectionReason: OrganizerApplicationRejectionReason | null;
  lastReviewedAt: string | null;
}

export interface OrganizerApplicationSubmissionDto {
  round: number;
  submitted_at: string;
  reviewed_at?: string | null;
  reviewed_by?: { account_id: string; name: string } | null;
  requested_fields?: string[] | null;
  note?: string | null;
}

/** Platform staff action recorded by Identity in `admin_audit_logs`. */
export type AuditActionCode =
  | "DOCUMENT_VIEWED"
  | "CLAIMED"
  | "ASSIGNED"
  | "RELEASED"
  | "APPROVED"
  | "SUPPLEMENT_REQUESTED"
  | "REJECTED"
  | "EXPIRED"
  | "ACCOUNT_LOCKED"
  | "ACCOUNT_UNLOCKED"
  | "ORGANIZATION_SUSPENDED"
  | "ORGANIZATION_REACTIVATED"
  | "REPRESENTATIVE_REASSIGNED"
  | "CONTENT_REMOVED";

/** Identity `AdminAuditLogResponse`; `actor` is null for actions the system took on its own. */
export interface AuditLogDto {
  id: string;
  occurredAt: string;
  actor: { accountId: string; name: string | null } | null;
  action: AuditActionCode;
  targetType: DocumentRecordType;
  targetId: string;
  note: string | null;
  metadata: {
    documentIds?: string[];
    urlExpiresInSeconds?: number;
    /** `SUPPLEMENT_REQUESTED`: fields the applicant must fix. */
    fields?: OrganizerApplicationSupplementField[];
    /** `REJECTED`: catalog reason. */
    reason?: OrganizerApplicationRejectionReason;
  } | null;
}

/** One entry of a record's audit log as shown on detail pages. */
export interface AuditEntry {
  id: string;
  occurredAt: string;
  /** Null for system actions. */
  actorName: string | null;
  action: AuditActionCode;
  /** Documents opened by a `DOCUMENT_VIEWED` entry. */
  documentIds: string[];
  /** Fields of a `SUPPLEMENT_REQUESTED` entry, of an application or a legal change request. */
  supplementFields: (OrganizerApplicationSupplementField | LegalChangeSupplementField)[];
  /** Reason of a `REJECTED` entry. */
  rejectionReason: OrganizerApplicationRejectionReason | null;
  note: string | null;
}

/** Records whose documents can be opened through `POST /api/v1/admin/document-views`. */
export type DocumentRecordType = "ORGANIZER_APPLICATION" | "ORGANIZATION_CHANGE_REQUEST";

/** Identity `AdminDocumentViewResponse`; the opening is already in the audit log. */
export interface DocumentViewDto {
  recordType: DocumentRecordType;
  recordId: string;
  expiresAt: string;
  documents: {
    /** `ID_CARD_FRONT`, `ID_CARD_BACK`, `BUSINESS_LICENSE` or `SUPPORTING_DOCUMENT_<n>`. */
    documentId: string;
    documentType: "ID_CARD_FRONT" | "ID_CARD_BACK" | "BUSINESS_LICENSE" | "SUPPORTING_DOCUMENT";
    url: string;
  }[];
}

/** One document opened in the viewer, served through a short-lived URL. */
export interface DocumentPage {
  /** `documentId` from Identity; the viewer labels it. */
  id: string;
  url: string;
  isPdf: boolean;
}

/** Status of a legal or payout change request (business rule 3.5). */
export type LegalChangeStatus =
  | "SUBMITTED"
  | "REVIEWING"
  | "NEEDS_INFO"
  | "APPROVED"
  | "REJECTED";

/** What a legal change request touches (Identity `OrganizationChangeType`). */
export type LegalChangeType =
  | "LEGAL_INFO"
  | "PAYOUT_ACCOUNT"
  | "REPRESENTATIVE"
  | "COMBINED"
  /** Nothing differs from the data in effect, for example only supporting documents were sent. */
  | "NONE";

/** Identity `ChangeRequestStatus` of a legal change request. */
export type LegalChangeStatusDto = "PENDING" | "REVIEWING" | "NEED_INFO" | "APPROVED" | "REJECTED";

/** Field of a legal change request a reviewer can ask the representative to fix (Identity `SUPPLEMENTABLE_FIELDS`). */
export type LegalChangeSupplementField =
  | "legalName"
  | "address"
  | "cityCode"
  | "businessLicenseKey"
  | "legalRepresentativeName"
  | "idCardNumber"
  | "idCardFrontKey"
  | "idCardBackKey"
  | "bankCode"
  | "bankName"
  | "bankAccountNo"
  | "bankAccountHolder"
  | "supportingDocumentKeys"
  | "reason";

/**
 * Identity `AdminOrganizationChangeRequestSummaryResponse`: a queue row of
 * `GET /api/v1/admin/organization-change-requests`, also returned by every review action.
 */
export interface AdminLegalChangeSummaryDto {
  id: string;
  status: LegalChangeStatusDto;
  changeType: LegalChangeType;
  /** Fields whose proposal differs from the data in effect (or that differed at approval). */
  changedFields: string[];
  organizationId: string;
  legalName: string | null;
  displayName: string | null;
  taxCode: string | null;
  requester: AdminReviewerDto | null;
  submittedAt: string;
  slaDueAt: string | null;
  overdue: boolean;
  assignee: AdminReviewerDto | null;
  claimedAt: string | null;
  lastReviewer: AdminReviewerDto | null;
  supplementDeadlineAt: string | null;
  updatedAt: string | null;
}

/** Identity `OrganizationLegalSnapshotResponse`; ID card and bank account numbers come masked. */
export interface LegalSnapshotDto {
  legalName: string | null;
  taxCode: string | null;
  address: string | null;
  cityCode: string | null;
  legalRepresentativeName: string | null;
  idCardNumber: string | null;
  bankCode: string | null;
  bankName: string | null;
  bankAccountNo: string | null;
  bankAccountHolder: string | null;
}

/** Identity `AdminOrganizationChangeRequestDetailResponse` of `GET .../organization-change-requests/{id}`. */
export interface AdminLegalChangeDetailDto {
  id: string;
  status: LegalChangeStatusDto;
  changeType: LegalChangeType;
  changedFields: string[];
  organization: {
    id: string;
    displayName: string | null;
    orgType: OrganizationType | null;
    status: "INACTIVE" | "ACTIVE" | "SUSPENDED" | "CLOSED";
    contactEmail: string | null;
  };
  requester: {
    accountId: string;
    email: string;
    fullName: string | null;
    displayName: string | null;
    phone: string | null;
    status: string;
    /** False when the requester is no longer the active representative; approval is then refused. */
    representative: boolean;
  } | null;
  current: LegalSnapshotDto;
  proposed: LegalSnapshotDto;
  reason: string | null;
  /** Document ids accepted by `POST /api/v1/admin/document-views`. */
  documentTypes: string[];
  submittedAt: string;
  slaDueAt: string | null;
  overdue: boolean;
  assignee: AdminReviewerDto | null;
  claimedAt: string | null;
  supplementFields: LegalChangeSupplementField[] | null;
  supplementDeadlineAt: string | null;
  note: string | null;
  rejectionReason: OrganizerApplicationRejectionReason | null;
  lastReviewer: AdminReviewerDto | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string | null;
}

/** One row of the legal change queue as the admin UI shows it. */
export interface LegalChangeRow {
  id: string;
  status: LegalChangeStatus;
  changeType: LegalChangeType;
  changedFields: string[];
  organizationId: string;
  legalName: string;
  displayName: string | null;
  taxCode: string | null;
  requester: AdminReviewer | null;
  submittedAt: string;
  slaDueAt: string | null;
  assignee: AdminReviewer | null;
  lastReviewer: AdminReviewer | null;
  supplementDeadlineAt: string | null;
}

/** A legal change request on the review screen. */
export interface LegalChangeDetail extends LegalChangeRow {
  organization: AdminLegalChangeDetailDto["organization"];
  requesterAccount: AdminLegalChangeDetailDto["requester"];
  current: LegalSnapshotDto;
  proposed: LegalSnapshotDto;
  reason: string | null;
  documentTypes: string[];
  supplementFields: LegalChangeSupplementField[];
  note: string | null;
  rejectionReason: OrganizerApplicationRejectionReason | null;
  reviewedAt: string | null;
}

/** Status of an event in the review queue (TASK 07). */
export type EventReviewStatus =
  | "NEW_SUBMITTED"
  | "CHANGE_SUBMITTED"
  | "APPROVED"
  | "REJECTED";

/** Request type in the event review queue: new event or important change. */
export type EventReviewType = "NEW_EVENT" | "IMPORTANT_CHANGE";

/** Sortable column keys in the event review table. */
export type EventReviewSortKey =
  | "nearestPerformanceAt"
  | "submittedAt"
  | "eventName"
  | "organizerName";

/** One row in the event review queue table. */
export interface EventReviewRowDto {
  id: string;
  event_name: string;
  organizer_id: string;
  organizer_name: string;
  review_type: EventReviewType;
  category_id: string;
  category_slug: string;
  category_name: string;
  city_code: string;
  city_name: string;
  venue_name: string;
  submitted_at: string;
  nearest_performance_at: string;
  sale_start_at: string | null;
  status: EventReviewStatus;
  assignee: { account_id: string; name: string } | null;
  total_capacity: number;
  min_price: number;
  max_price: number;
  session_count: number;
  change_summary?: string | null;
  banner_url?: string | null;
}

/** Metadata returned with event review queue queries. */
export interface EventReviewListMeta {
  total: number;
  page: number;
  page_size: number;
  has_next: boolean;
  counts_by_status: Record<EventReviewStatus, number>;
}

export interface EventReviewSessionDto {
  id: string;
  session_no: number;
  starts_at: string;
  ends_at: string;
  check_in_starts_at?: string;
  check_in_ends_at?: string;
  status: "SCHEDULED" | "CANCELLED" | "COMPLETED";
}

export interface EventReviewTicketClassDto {
  id: string;
  name: string;
  seat_type: "NUMBERED" | "GA";
  zone_name?: string;
  price: number;
  total_quantity: number;
  max_per_order: number;
  sale_start_at: string;
  sale_end_at: string;
  early_bird?: {
    price: number;
    ends_at: string | null;
    remaining_quantity: number | null;
  } | null;
  group_discount?: {
    min_quantity: number;
    discount_type: "PERCENTAGE" | "FIXED_AMOUNT";
    discount_value: number;
  } | null;
}

export interface EventReviewSeatMapZoneDto {
  id: string;
  name: string;
  capacity: number;
  color?: string;
}

export interface EventReviewSeatMapDto {
  id: string;
  name: string;
  thumbnail_url?: string;
  total_seats: number;
  zones: EventReviewSeatMapZoneDto[];
}

export type EventReviewRefundPolicyDto =
  | { type: "NO_REFUND" }
  | { type: "TIME_BASED"; tiers: { min_days_before: number; refund_percent: number }[] };

export interface EventReviewVoucherDto {
  code: string;
  discount_type: "PERCENTAGE" | "FIXED_AMOUNT";
  discount_value: number;
  min_order_value?: number;
  usage_limit?: number;
}

export interface EventReviewFeeRateDto {
  rate_percent: number;
  source: "EVENT" | "ORGANIZER" | "DEFAULT";
}

/** Impact summary on sold tickets when an important change is requested (TASK 09). */
export interface EventImpactSummaryDto {
  total_tickets_sold: number;
  affected_sessions: {
    session_id: string;
    session_no: number;
    tickets_sold: number;
    change_description: string;
  }[];
  affected_ticket_classes: {
    ticket_class_id: string;
    name: string;
    tickets_sold: number;
    change_description: string;
  }[];
}

/** Snapshot of an event state for before/after comparison (TASK 09). */
export interface EventVersionSnapshotDto {
  event_name: string;
  /** Set only when the request changes the category. */
  category_name?: string;
  sale_start_at: string | null;
  sale_end_at: string | null;
  venue_name: string;
  city_name: string;
  sessions: EventReviewSessionDto[];
  ticket_classes: EventReviewTicketClassDto[];
  refund_policy: EventReviewRefundPolicyDto;
  banner_url?: string | null;
  description_html: string;
}

/** Information on content removed due to compliance violation (TASK 09). */
export interface ContentViolationDto {
  is_removed: boolean;
  removed_at?: string;
  removed_by?: string;
  reason?: string;
}

/** Full event review detail payload (TASK 08 / TASK 09). */
export interface EventReviewDetailDto extends EventReviewRowDto {
  sale_end_at: string | null;
  organizer_status: "ACTIVE" | "LOCKED" | "PENDING";
  description_html: string;
  rules_text: string;
  faqs: { question: string; answer: string }[];
  sessions: EventReviewSessionDto[];
  ticket_classes: EventReviewTicketClassDto[];
  seat_map: EventReviewSeatMapDto | null;
  /** The seat map as the organizer configured it, with seat positions, for the read-only drawing. */
  seat_template?: OrgSeatTemplate | null;
  /** Review steps taken from the catalog approval record (claim, approve, reject), newest first. */
  audit_entries?: AuditEntry[];
  refund_policy: EventReviewRefundPolicyDto;
  vouchers: EventReviewVoucherDto[];
  fee_rate: EventReviewFeeRateDto;

  // IMPORTANT_CHANGE fields (TASK 09)
  change_reason?: string;
  impact_summary?: EventImpactSummaryDto;
  current_version?: EventVersionSnapshotDto;

  // Read-only / risk control fields for approved events (TASK 09)
  is_sales_paused?: boolean;
  banner_violation?: ContentViolationDto;
  description_violation?: ContentViolationDto;
  review_note?: string | null;
}

/**
 * identity `organizations.status` (data model 3.2, business rule 3.6). The list only offers the
 * first two; `CLOSED` can still be read on a record opened from search.
 */
export type OrganizationStatus = "ACTIVE" | "SUSPENDED" | "CLOSED";

/** Statuses with a tab on the organizations list. */
export type OrganizationTabStatus = Exclude<OrganizationStatus, "CLOSED">;

/** identity `organizations.org_type`. */
export type OrganizationType = "INDIVIDUAL" | "BUSINESS";

export type OrganizationSortKey = "legalName" | "onSaleEvents" | "unpaidDebt" | "createdAt";

/** Sale state of one event of the organization, as read by the admin (TASK 13). */
export type OrganizationEventState =
  | "ON_SALE"
  | "SALE_PAUSED"
  | "PENDING_APPROVAL"
  | "DRAFT"
  | "COMPLETED"
  | "CANCELLED";

/** Public display field an admin may take down for a violation (business rule 3.5). */
export type OrganizationDisplayField = "DISPLAY_NAME" | "LOGO" | "DESCRIPTION";

export interface AdminActorDto {
  account_id: string;
  name: string;
}

export interface OrganizationRepresentativeDto extends AdminActorDto {
  email: string;
}

/** One row of the organizations list (TASK 13.1). */
export interface OrganizationRowDto {
  id: string;
  legal_name: string;
  display_name: string;
  /** Required for `BUSINESS`, may be null for `INDIVIDUAL`. */
  tax_code: string | null;
  org_type: OrganizationType;
  representative: OrganizationRepresentativeDto | null;
  /** Events on sale; null while the Catalog figure is not served with the organization. */
  on_sale_event_count: number | null;
  /** Own platform fee in basis points; null means the platform-wide rate applies. */
  fee_rate_bp: number | null;
  /** Remaining amount of unpaid and partially paid debts; null while Payment's figure is not served. */
  unpaid_debt_amount: number | null;
  status: OrganizationStatus;
  created_at: string;
}

export interface OrganizationMemberDto {
  account_id: string;
  name: string;
  email: string;
  role: OrgRoleCode;
  is_representative: boolean;
  joined_at: string;
}

export interface OrganizationEventDto {
  id: string;
  name: string;
  state: OrganizationEventState;
  /** Next upcoming show; null when none is scheduled. */
  next_show_at: string | null;
  /** True when sales stopped because the organization was suspended. */
  paused_by_suspension: boolean;
}

/** Progress of the Catalog step that follows a suspension or reactivation. */
export interface OrganizationSalesSyncDto {
  status: "PENDING" | "CONFIRMED";
  /** Events Catalog paused or resumed; null until it confirms. */
  event_count: number | null;
}

/** Suspension or reactivation of the organization, with the mandatory reason. */
export interface OrganizationStatusChangeDto {
  id: string;
  action: "SUSPEND" | "UNSUSPEND";
  reason: string;
  occurred_at: string;
  actor: AdminActorDto;
  /** Pause of the events on sale (SUSPEND) or their resumption (UNSUSPEND). */
  sales_sync?: OrganizationSalesSyncDto | null;
}

/** Display content taken down by an admin, kept so the takedown can be traced. */
export interface OrganizationDisplayRemovalDto {
  id: string;
  field: OrganizationDisplayField;
  reason: string;
  occurred_at: string;
  actor: AdminActorDto;
}

export interface OrganizationPayoutAccountDto {
  bank_name: string | null;
  account_number: string;
  account_holder: string;
}

/** Full organization record for the detail page (TASK 13.2). */
export interface OrganizationDetailDto extends OrganizationRowDto {
  address: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  logo_url: string | null;
  description: string | null;
  payout_account: OrganizationPayoutAccountDto | null;
  verified_at: string | null;
  members: OrganizationMemberDto[];
  /** Events, settlements and debts belong to other services; null while they are not served here. */
  events: OrganizationEventDto[] | null;
  settlements: SettlementRowDto[] | null;
  debts: DebtRowDto[] | null;
  fee_rate_note: string | null;
  fee_rate_updated_at: string | null;
  fee_rate_updated_by: AdminActorDto | null;
  /** Platform-wide rate in basis points, shown next to the own rate; null while it is not served. */
  default_fee_rate_bp: number | null;
  status_history: OrganizationStatusChangeDto[];
  display_removals: OrganizationDisplayRemovalDto[];
}

/** How an account signs in: password (`password_hash`) and/or Google (`google_id`). */
export type AccountSignInMethod = "PASSWORD" | "GOOGLE";

/** identity `accounts.status` as staff see it; `LOCKED` is what a staff lock sets (rule 2.3). */
export type UserStatus = "ACTIVE" | "LOCKED" | "INACTIVE";

export type UserSortKey = "name" | "createdAt";

/** The account's membership in its one organization (business rule 4.1). */
export interface UserMembershipDto {
  organization_id: string;
  organization_name: string;
  organization_status: OrganizationStatus;
  role: OrgRoleCode;
  is_representative: boolean;
  joined_at: string;
  /** False while the account is locked: a locked account loses its membership rights. */
  is_active: boolean;
}

/** One row of the users list (TASK 14.1). */
export interface UserRowDto {
  id: string;
  email: string;
  display_name: string | null;
  full_name: string | null;
  sign_in_methods: AccountSignInMethod[];
  membership: UserMembershipDto | null;
  /** Quản lý nền tảng accounts cannot be locked from this screen. */
  is_platform_admin: boolean;
  status: UserStatus;
  created_at: string;
}

export interface UserListMeta {
  total: number;
  counts_by_status: Record<UserStatus, number>;
}

/** Lock or unlock of an account, with the mandatory reason (business rule 2.3). */
export interface AccountStatusChangeDto {
  id: string;
  action: "LOCK" | "UNLOCK";
  reason: string;
  occurred_at: string;
  actor: AdminActorDto;
}

/** Full account record for the detail page (TASK 14.2); orders and tickets are counts only. */
export interface UserDetailDto extends UserRowDto {
  phone: string | null;
  terms_accepted_at: string | null;
  /** Orders and valid tickets belong to other services; null while they are not served here. */
  order_count: number | null;
  valid_ticket_count: number | null;
  status_history: AccountStatusChangeDto[];
}

/** One category of the ordered list (TASK 15), catalog `categories` plus its event count. */
export interface AdminCategoryDto {
  id: string;
  slug: string;
  name: { vi: string; en: string };
  display_order: number;
  is_active: boolean;
  /** Events that belong to the category. */
  event_count: number;
}

/** Create or edit payload of a category. */
export interface AdminCategoryInput {
  name_vi: string;
  name_en: string;
  slug: string;
}

/** Sale state of a featured event as the admin sees it: the buyer states plus "ended". */
export type FeaturedEventState = "ON_SALE" | "SOLD_OUT" | "SALE_PAUSED" | "CANCELLED" | "ENDED";

/** One event shown in the featured list or in the add-event search (TASK 16). */
export interface FeaturedEventDto {
  /** Catalog `events._id` (UUID), used as the event code. */
  id: string;
  slug: string;
  name: { vi: string; en: string };
  /** Null when the event has no banner yet. */
  banner_url: string | null;
  /** Null when Identity cannot name the organization, and in search results (public list). */
  organizer_name: string | null;
  /** Nearest session that has not started; null when none is left. */
  next_session_at: string | null;
  state: FeaturedEventState;
  is_featured: boolean;
}

/** Lifecycle of a voucher (business rule 3.3), derived from its stored fields. */
export type PromotionStatus = "ACTIVE" | "PAUSED" | "EXHAUSTED" | "EXPIRED" | "DRAFT";

/** booking `vouchers.discount_type`. */
export type PromotionDiscountType = "PERCENTAGE" | "FIXED_AMOUNT";

/** Where a platform voucher applies: every event, some categories or some events. */
export type PromotionScopeType = "ALL" | "CATEGORY" | "EVENT";

export interface PromotionScopeTargetDto {
  id: string;
  name: { vi: string; en: string };
  banner_url?: string;
  category_name?: { vi: string; en: string };
  city_name?: { vi: string; en: string };
  venue_name?: { vi: string; en: string };
  starts_at?: string | null;
}

/** One platform-funded voucher (TASK 17), booking `vouchers` with `sponsor_type = PLATFORM`. */
export interface PromotionDto {
  id: string;
  code: string;
  discount_type: PromotionDiscountType;
  /** Percent (1-100) or VND, depending on the type. */
  discount_value: number;
  /** Cap in VND; required for a percentage discount, null for a fixed amount. */
  max_discount: number | null;
  scope_type: PromotionScopeType;
  /** Categories or events of the scope; empty for `ALL`. */
  scope_targets: PromotionScopeTargetDto[];
  valid_from: string;
  valid_until: string;
  max_usage: number;
  used_count: number;
  per_account_limit: number;
  min_order_value: number;
  status: PromotionStatus;
  /** Discount paid by Tickeasy on every use so far, VND. */
  budget_spent: number;
  created_at: string;
}

/** One order that used the voucher (booking `voucher_usages`). */
export interface PromotionUsageDto {
  id: string;
  order_id: string;
  account_id: string;
  discount_amount: number;
  used_at: string;
}

export interface PromotionDetailDto extends PromotionDto {
  usages: PromotionUsageDto[];
}

export interface PromotionListMeta {
  total: number;
  counts_by_status: Record<PromotionStatus, number>;
}

export type PromotionSortKey = "code" | "validUntil" | "usage";

/**
 * Platform voucher as Booking returns it from `/api/v1/admin/vouchers`; `status` already accounts
 * for the uses and the validity period.
 */
export interface PlatformVoucherApiDto {
  id: string;
  code: string;
  sponsorType: "PLATFORM";
  discountType: PromotionDiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  currency: "VND";
  targetType: PromotionScopeType;
  /** Catalog category or event ids; empty for `ALL`. */
  targetIds: string[];
  validFrom: string | null;
  validUntil: string | null;
  maxUsage: number | null;
  usedCount: number;
  perAccountLimit: number;
  minOrderAmount: number;
  status: PromotionStatus;
  budgetSpent: number;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** One use as Booking returns it from `/api/v1/admin/vouchers/{id}/usages`. */
export interface VoucherUsageApiDto {
  id: string;
  orderId: string;
  accountId: string;
  discountAmount: number;
  currency: "VND";
  sponsorType: "ORGANIZER" | "PLATFORM";
  usedAt: string;
}

/** Create or edit payload of a platform voucher (TASK 17.2). */
export interface PromotionInput {
  code: string;
  discount_type: PromotionDiscountType;
  discount_value: number | null;
  max_discount: number | null;
  scope_type: PromotionScopeType;
  scope_target_ids: string[];
  valid_from: string;
  valid_until: string;
  max_usage: number | null;
  per_account_limit: number | null;
  min_order_value: number | null;
}

/** Level a platform fee rate comes from, highest priority first (business rule 2.2). */
export type FeeRateScope = "EVENT" | "ORGANIZATION" | "PLATFORM";

/** A rate set at one level, with when it took effect and who set it. */
export interface FeeRateSettingDto {
  rate_bp: number;
  note: string | null;
  effective_at: string;
  updated_by: AdminActorDto | null;
}

/** Rate frozen at the event's first approval (catalog `feeRateBp`, `feeSource`, `feeLockedAt`). */
export interface LockedFeeRateDto {
  rate_bp: number;
  source: FeeRateScope;
  locked_at: string;
}

export interface FeeRateEventDto {
  id: string;
  name: string;
  organization_id: string;
  organization_name: string;
  /** Own rate set before the first approval; null when none. */
  override: FeeRateSettingDto | null;
  /** Set once the event has been approved; its rate can no longer change. */
  locked: LockedFeeRateDto | null;
}

export interface FeeRateOrganizationDto {
  id: string;
  legal_name: string;
  display_name: string;
  override: FeeRateSettingDto | null;
}

export interface FeeRateHistoryEntryDto {
  id: string;
  scope: FeeRateScope;
  target_name: string | null;
  /** Null when the level had no own rate before. */
  previous_bp: number | null;
  /** Null when an own rate was removed. */
  new_bp: number | null;
  note: string | null;
  occurred_at: string;
  actor: AdminActorDto;
}

/** Everything the fee rate screen shows (TASK 18). */
export interface FeeRateOverviewDto {
  platform: FeeRateSettingDto;
  organizations: FeeRateOrganizationDto[];
  events: FeeRateEventDto[];
  history: FeeRateHistoryEntryDto[];
}

/** Changes saved together from the fee rate screen. */
export interface FeeRateChangesInput {
  platform_bp: number | null;
  organizations: { id: string; rate_bp: number | null; note: string | null }[];
  events: { id: string; rate_bp: number | null }[];
}

/** Backend Catalog Sprint 2: Default Fee Rate Response (API 24). */
export interface DefaultFeeRateResponse {
  defaultFeeRateBp: number;
  gatewayPaymentFeeRateBp: number;
  buyerCancellationMaxRefundRateBp: number;
  currency: string;
  financeConfigVersion: string;
  /** Account id of the admin who saved it last; Catalog returns no display name. */
  updatedBy: string | null;
  updatedAt: string;
}

/** Backend Catalog Sprint 2: Update Default Fee Rate Request (API 25). */
export interface UpdateDefaultFeeRateRequest {
  defaultFeeRateBp: number;
  gatewayPaymentFeeRateBp?: number;
}

/** Backend Catalog Sprint 2: Fee Rate Override Response (API 26-28). */
export interface FeeRateOverrideResponse {
  id: string;
  scope: "ORGANIZATION" | "EVENT";
  targetId: string;
  feeRateBp: number;
  reason: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Backend Catalog Sprint 2: Create Fee Rate Override Request (API 27). */
export interface CreateFeeRateOverrideRequest {
  scope: "ORGANIZATION" | "EVENT";
  targetId: string;
  feeRateBp: number;
  reason: string;
  effectiveFrom?: string;
  effectiveTo?: string | null;
}

/** Backend Catalog Sprint 2: Update Fee Rate Override Request (API 28). */
export interface UpdateFeeRateOverrideRequest {
  feeRateBp: number;
  reason: string;
  effectiveFrom?: string;
  effectiveTo?: string | null;
}

/** Backend Catalog Sprint 2: Fee Rate Overrides Query Params (API 26). */
export interface FeeRateOverridesQueryParams {
  scope?: "ORGANIZATION" | "EVENT";
  /** The organization or event id; the only target filter the backend accepts. */
  targetId?: string;
  page?: number;
  size?: number;
}

/**
 * `FeeRateChangeResponse`, one row of `GET /api/v1/admin/fee-rates/history` (b4). `key` names the
 * changed value: `defaultFeeRateBp` / `gatewayPaymentFeeRateBp` on `PLATFORM`, `feeRateBp` on the
 * other scopes. `previousValue` is null for a first own rate; `newValue` is null after removal.
 * Catalog returns the actor account id only, without a display name.
 */
export interface FeeRateHistoryApiDto {
  id: string;
  scope: FeeRateScope;
  targetId: string | null;
  key: string;
  previousValue: number | null;
  newValue: number | null;
  note: string | null;
  occurredAt: string;
  actor: { accountId: string; name: string | null } | null;
}

/** Query parameters of the fee rate history list (b4). */
export interface FeeRateHistoryQueryParams {
  scope?: "ORGANIZATION" | "EVENT";
  targetId?: string;
  page?: number;
  size?: number;
}

/** `AdminEventSummaryResponse`, one row of `GET /api/v1/admin/events` (b6). */
export interface AdminEventSummaryApiDto {
  id: string;
  orgId: string;
  slug: string;
  name: LocalizedTextDto;
  bannerUrl: string | null;
  status: string;
  salePaused: boolean;
  saleStartAt: string | null;
  saleEndAt: string | null;
  createdAt: string;
  /** Frozen at the first approval; all four stay null while the event was never approved. */
  feeRateBp: number | null;
  feeSource: "EVENT_OVERRIDE" | "ORGANIZATION_OVERRIDE" | "PLATFORM_DEFAULT" | null;
  feeLockedAt: string | null;
  firstApprovedAt: string | null;
}

/** Period picker of the dashboard (TASK 20). */
export type DashboardPeriod = "7d" | "30d" | "month" | "custom";

/** A figure for the chosen period and the same-length period just before it. */
export interface DashboardMetricDto {
  current: number;
  previous: number;
}

/** One point of the GMV line: a day, or a week when the period is long. */
export interface DashboardGmvPointDto {
  /** First day of the bucket (yyyy-MM-dd, venue time zone). */
  date: string;
  /** Matching day of the previous period. */
  previous_date: string;
  gmv: number;
  previous_gmv: number;
}

export interface DashboardTopEventDto {
  id: string;
  name: LocalizedTextDto;
  /** Null when Identity could not name the organization. */
  organization_name: string | null;
  gmv: number;
  tickets_sold: number;
  platform_fee: number;
}

export interface DashboardOverviewDto {
  /** Inclusive days, yyyy-MM-dd. */
  range: { from: string; to: string };
  previous_range: { from: string; to: string };
  bucket: "DAY" | "WEEK";
  metrics: {
    gmv: DashboardMetricDto;
    /** Counted at the end of each period; null when the backend has no such figure. */
    active_organizations: DashboardMetricDto | null;
    events_on_sale: DashboardMetricDto | null;
    tickets_sold: DashboardMetricDto;
    platform_fee_revenue: DashboardMetricDto;
    tickets_refunded: DashboardMetricDto;
  };
  series: DashboardGmvPointDto[];
  top_events: DashboardTopEventDto[];
}

/** `AdminOrganizationPersonResponse` of Identity: a representative, member or acting staff. */
export interface AdminOrganizationPersonApiDto {
  accountId: string;
  name: string | null;
  email: string | null;
}

/** `AdminOrganizationSummaryResponse`, one row of `GET /api/v1/admin/organizations`. */
export interface AdminOrganizationSummaryApiDto {
  id: string;
  legalName: string;
  displayName: string | null;
  taxCode: string | null;
  orgType: OrganizationType;
  representative: AdminOrganizationPersonApiDto | null;
  feeRateBp: number | null;
  status: OrganizationStatus;
  createdAt: string;
}

export interface AdminOrganizationMemberApiDto {
  membershipId: string;
  accountId: string;
  name: string | null;
  email: string | null;
  roleCode: string;
  representative: boolean;
  joinedAt: string;
}

export interface AdminOrganizationSuspensionApiDto {
  suspensionId: string;
  status: "IN_FORCE" | "LIFTED";
  reason: string;
  suspendedBy: AdminOrganizationPersonApiDto | null;
  suspendedAt: string;
  salesPauseStatus: "PENDING" | "CONFIRMED";
  salesPausedEventCount: number | null;
  salesPausedAt: string | null;
  liftedReason: string | null;
  liftedBy: AdminOrganizationPersonApiDto | null;
  liftedAt: string | null;
  salesResumeStatus: "PENDING" | "CONFIRMED" | null;
  salesResumedEventCount: number | null;
  salesResumedAt: string | null;
}

export interface AdminOrganizationContentRemovalApiDto {
  id: string;
  field: OrganizationDisplayField;
  reason: string;
  removedAt: string;
  actor: AdminOrganizationPersonApiDto | null;
}

/** `AdminOrganizationDetailResponse`, also the result of every action on the organization. */
export interface AdminOrganizationDetailApiDto extends AdminOrganizationSummaryApiDto {
  address: string | null;
  cityCode: string | null;
  legalRepresentativeName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  logoUrl: string | null;
  description: string | null;
  payoutAccount: { bankCode: string | null; bankName: string | null; accountNumber: string; accountHolder: string | null } | null;
  members: AdminOrganizationMemberApiDto[];
  feeRateNote: string | null;
  feeRateUpdatedAt: string | null;
  feeRateUpdatedBy: AdminOrganizationPersonApiDto | null;
  suspension: AdminOrganizationSuspensionApiDto | null;
  suspensions: AdminOrganizationSuspensionApiDto[];
  contentRemovals: AdminOrganizationContentRemovalApiDto[];
  verifiedAt: string | null;
  updatedAt: string;
}

export interface AdminAccountMembershipApiDto {
  organizationId: string;
  organizationName: string | null;
  organizationStatus: OrganizationStatus;
  role: string;
  isRepresentative: boolean;
  joinedAt: string;
  isActive: boolean;
}

/** `AdminAccountSummaryResponse`, one row of `GET /api/v1/admin/accounts`. */
export interface AdminAccountSummaryApiDto {
  id: string;
  email: string;
  displayName: string | null;
  fullName: string | null;
  signInMethods: AccountSignInMethod[];
  membership: AdminAccountMembershipApiDto | null;
  isPlatformAdmin: boolean;
  status: UserStatus | "DELETED";
  createdAt: string;
}

/** `AdminAccountListResponse`: a Spring page plus the counts that feed the status tabs. */
export interface AdminAccountListApiDto {
  content: AdminAccountSummaryApiDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  countsByStatus: Partial<Record<UserStatus | "DELETED", number>>;
}

/** `AdminAccountDetailResponse`, also the result of lock and unlock. */
export interface AdminAccountDetailApiDto extends AdminAccountSummaryApiDto {
  phone: string | null;
  termsAcceptedAt: string | null;
  orderCount: number | null;
  validTicketCount: number | null;
  statusHistory: {
    id: string;
    action: "LOCK" | "UNLOCK";
    reason: string;
    occurredAt: string;
    actor: { accountId: string; name: string | null } | null;
  }[];
}

/** Level a platform fee was taken from, as Catalog names it. */
export type CatalogFeeSource = "EVENT_OVERRIDE" | "ORGANIZATION_OVERRIDE" | "PLATFORM_DEFAULT";

/** The fields of Catalog's `AdminEventSummaryResponse` (`GET /api/v1/admin/events`) the fee screen reads. */
export interface AdminEventFeeSummaryResponse {
  id: string;
  status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "PUBLISHED" | "COMPLETED" | "CANCELLED";
  salePaused: boolean;
  orgId: string;
  slug: string;
  name: { vi?: string | null; en?: string | null };
  /** The four fee fields are null until the first approval locks the fee. */
  feeRateBp: number | null;
  feeSource: CatalogFeeSource | null;
  feeLockedAt: string | null;
  firstApprovedAt: string | null;
}

/** Catalog's `FeeRateChangeResponse`, one entry of `GET /api/v1/admin/fee-rates/history`. */
export interface FeeRateChangeResponse {
  id: string;
  scope: FeeRateScope;
  /** Organization or event the rate belongs to; null for the platform rate. */
  targetId: string | null;
  key: string;
  previousValue: number | null;
  newValue: number | null;
  note: string | null;
  occurredAt: string;
  actor: { accountId: string; name: string | null } | null;
}

/** The fields of Catalog's `AdminEventDetailResponse` the review screen reads. */
export interface AdminEventModerationResponse {
  salePaused: boolean;
  contentRemoval: { removedBy: string; removedAt: string; reason: string; removedFields: string[] } | null;
}

/** Catalog's `ChangeRequestImpactResponse`: tickets of paid orders in the sessions a request touches. */
export interface ChangeRequestImpactResponse {
  orderCount: number;
  ticketCount: number;
  sessions: { sessionId: string; sessionNo: number | null; startsAt: string | null; orderCount: number; ticketCount: number }[];
}

/** `AdminEventSubmissionSummaryResponse`, one row of `GET /api/v1/admin/event-submissions`. */
export interface AdminEventSubmissionSummaryResponse {
  eventId: string;
  orgId: string;
  slug: string;
  name: LocalizedTextDto;
  eventStatus: string;
  approvalStatus: "PENDING" | "IN_REVIEW" | "APPROVED" | "REJECTED";
  submittedBy: string | null;
  submittedAt: string;
  assignedAdminId: string | null;
  claimedAt: string | null;
  revision: number;
}

/** `AdminEventReviewCountsResponse`, payload of `GET /api/v1/admin/event-review-counts`. */
export interface AdminEventReviewCountsDto {
  eventSubmissions: { pending: number; unclaimed: number; overdue: number };
  eventChangeRequests: { pending: number; unclaimed: number; overdue: number };
  slaBusinessDays: number;
}

export interface UserListQuery {
  status: UserStatus;
  keyword?: string;
  sort?: UserSortKey;
  direction?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface UserListPayload {
  items: UserRowDto[];
  meta: UserListMeta;
}

export interface OrganizationListQuery {
  status: OrganizationTabStatus;
  keyword?: string;
  sort?: OrganizationSortKey;
  direction?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export type AssigneeFilter = "all" | "mine" | "others" | "unassigned";

export type ApplicationDecision =
  | { kind: "claim" }
  | { kind: "release" }
  | { kind: "approve" }
  | { kind: "requestInfo"; fields: string[]; note: string }
  | { kind: "reject"; reasonLabel: string; note: string };

export interface EventReviewListQuery {
  status: EventReviewStatus;
  keyword: string;
  organizer?: string | null;
  category?: string | null;
  city?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  assignee?: AssigneeFilter | null;
  sort: EventReviewSortKey;
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
}
