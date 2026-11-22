/** Notification Service broadcast_campaigns lifecycle and single delivery channel. */
export type BroadcastStatus = "DRAFT" | "SCHEDULED" | "PROCESSING" | "COMPLETED" | "CANCELLED" | "FAILED";
export type BroadcastChannel = "EMAIL" | "SMS";
export interface BroadcastValues {
  session_id: string | null;
  channel: BroadcastChannel;
  title: string;
  content: string;
  scheduled_at: string | null;
}
export interface OrgBroadcastDto extends BroadcastValues {
  id: string;
  org_id: string;
  event_id: string;
  created_by: string;
  subject: string | null;
  status: BroadcastStatus;
  recipient_count: number;
  sent_count: number;
  failed_count: number;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}
export interface OrgBroadcastData {
  campaigns: OrgBroadcastDto[];
  recipients: { session_id: string | null; channel: BroadcastChannel; count: number }[];
}

/** Campaign as Notification Service answers it (`BroadcastResponse`, camelCase). */
export interface ApiBroadcast {
  id: string;
  orgId: string;
  eventId: string;
  createdBy: string;
  sessionId: string | null;
  channel: BroadcastChannel;
  title: string;
  subject: string | null;
  content: string;
  status: BroadcastStatus;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

/** `BroadcastAudienceResponse`: the first row (`sessionId` null) counts the whole event. */
export interface ApiBroadcastAudience {
  channel: BroadcastChannel;
  recipients: { sessionId: string | null; count: number }[];
}
