// Organizer refund requests: request list per event, admin queue and session claims.
db.refund_requests.createIndex(
  { "eventId": 1, "orgId": 1, "submittedAt": -1 },
  { name: "idx_refund_requests_event_org_submitted" }
);

db.refund_requests.createIndex(
  { "status": 1, "submittedAt": 1 },
  { name: "idx_refund_requests_status_submitted" }
);

// refund_request_sessions uses the session id as _id, which already guarantees that a session is
// claimed by at most one unfinished request. This index serves release by request.
db.refund_request_sessions.createIndex(
  { "refundRequestId": 1 },
  { name: "idx_refund_request_sessions_request" }
);
