/** Values of notification-service `in_app_notifications.type`. */
export type InAppNotificationType = "ORDER" | "EVENT" | "SYSTEM" | "PAYOUT";

/** Gateway payload for one in-app notification (mirrors `in_app_notifications`). */
export interface InAppNotificationDto {
  id: string;
  type: InAppNotificationType;
  title: string;
  body: string;
  link_url: string | null;
  ref_type: "ORDER" | "EVENT" | "SETTLEMENT" | null;
  ref_id: string | null;
  read_at: string | null;
  created_at: string;
}
