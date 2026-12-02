import type { OrgStaffMember } from "./org-staff";

/** Identity organization fields; decrypted secrets and document URLs are fetched separately. */
export interface OrgDisplayValues {
  display_name: string;
  description: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  logo_key: string | null;
  logo_url: string | null;
}

export interface OrgLegalValues {
  legal_name: string;
  address: string | null;
  legal_representative_name: string;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_account_holder: string | null;
}

export interface ProfileDocument {
  key: string;
  name: string;
  content_type: string;
}

/** Provisional frontend projection: request/transfer/closure contracts are not published yet. */
export interface OrgProfileData {
  id: string;
  display: OrgDisplayValues;
  org_type: "INDIVIDUAL" | "BUSINESS";
  tax_code: string | null;
  legal: OrgLegalValues;
  documents: ProfileDocument[];
  representative_membership_id: string;
  managers: OrgStaffMember[];
  change_request: {
    id: string;
    status: "PENDING";
    values: OrgLegalValues;
    document_keys: string[];
    reason: string;
    submitted_at: string;
  } | null;
  transfer: {
    id: string;
    from_membership_id: string;
    to_membership_id: string;
    status: "AWAITING_RECIPIENT" | "PENDING_APPROVAL" | "COMPLETED";
    legal_change_request_id: string | null;
    sender_confirmed_at: string;
    recipient_confirmed_at: string | null;
    accepted_contract_version: string | null;
    accepted_by_account_id: string | null;
  } | null;
  closure: { id: string; submitted_at: string } | null;
  closure_conditions: { unfinished_events: number; unpaid_settlements: number; unresolved_debt_amount: number; currency: "VND" };
  /** True when backend closure eligibility check is temporarily unavailable (BE-DEBT-02). */
  closure_check_unavailable?: boolean;
  updated_at: string | null;
}

/** Every OTP is bound to an immutable action and the account that requested it. */
export type ProfileSensitiveAction =
  | { type: "legal"; values: OrgLegalValues; reason: string; documents: ProfileDocument[] }
  | { type: "transfer"; target_id: string; includes_legal_change: boolean }
  | { type: "accept-transfer"; transfer_id: string; contract_version: string }
  | { type: "close" };

export interface ProfileChallenge {
  id: string;
  destination: string;
  resend_after_seconds: number;
  expires_at: string;
}

export interface ProfileMockState {
  data: OrgProfileData;
  initial_account_id: string;
  uploaded_documents: Record<string, string>;
}
