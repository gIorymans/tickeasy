import { API_BASE_URL, IS_MOCK_API } from "@/config/api";

/**
 * Base URL of the API Gateway accessed by the Next.js server-side BFF.
 * In development, defaults to the dev gateway or standard localhost:8080.
 */
export const IDENTITY_GATEWAY_URL: string = (
  process.env.IDENTITY_GATEWAY_URL ??
  process.env.DEV_GATEWAY_URL ??
  (API_BASE_URL && !API_BASE_URL.startsWith("/") ? API_BASE_URL : "")
).replace(/\/$/, "");

/**
 * Dedicated mock flag for the Identity domain (CONV-001).
 * When NEXT_PUBLIC_IDENTITY_MOCK is explicitly configured ("true" or "false"), respect it.
 * Otherwise, if an explicit Gateway URL is provided, real backend is used.
 * If neither is configured, fallback to global IS_MOCK_API.
 */
export const IS_IDENTITY_MOCK: boolean =
  process.env.NEXT_PUBLIC_IDENTITY_MOCK === "true" ||
  (process.env.NEXT_PUBLIC_IDENTITY_MOCK === undefined &&
    IS_MOCK_API &&
    !process.env.IDENTITY_GATEWAY_URL &&
    !process.env.NEXT_PUBLIC_IDENTITY_GATEWAY_URL);

/**
 * Target endpoint paths on the API Gateway (all starting with /api/v1).
 */
export const IDENTITY_API_PATHS = {
  // Cụm 1: Auth & Session
  registrations: "/api/v1/registrations",
  emailVerifications: "/api/v1/email-verifications",
  emailVerificationsConfirm: "/api/v1/email-verifications/confirm",
  sessions: "/api/v1/sessions",
  currentSession: "/api/v1/sessions/current",
  refreshSession: "/api/v1/sessions/current/refresh",
  googleAuthorization: "/api/v1/oauth/google/authorization",
  googleCallback: "/api/v1/oauth/google/callback",
  googleExchange: "/api/v1/oauth/google/exchange",
  passwordResets: "/api/v1/password-resets",
  passwordResetsConfirm: "/api/v1/password-resets/confirm",

  // Cụm 2: Account & Profile
  currentAccount: "/api/v1/accounts/me",
  profile: "/api/v1/accounts/me/profile",
  avatar: "/api/v1/accounts/me/avatar",
  password: "/api/v1/accounts/me/password",
  verifications: "/api/v1/accounts/me/verifications",
  deletionEligibility: "/api/v1/accounts/me/deletion-eligibility",

  // Cụm 3: Master Data & Organizer Application
  banks: "/api/v1/banks",
  organizerContract: "/api/v1/organizer-contracts/current",
  organizerApplications: "/api/v1/organizer-applications",
  currentApplication: "/api/v1/organizer-applications/current",
  submitApplication: "/api/v1/organizer-applications/current/submit",
  applicationDocuments: "/api/v1/organizer-applications/documents",

  // Cụm 4: Organization Operations
  currentMembership: "/api/v1/memberships/current",
  currentOrganization: "/api/v1/organizations/current",
  legalProfile: "/api/v1/organizations/current/legal-profile",
  organizationDocuments: "/api/v1/organizations/current/documents",
  changeRequests: "/api/v1/organizations/current/change-requests",
  representativeTransfers: "/api/v1/organizations/current/representative-transfers",
  closureEligibility: "/api/v1/organizations/current/closure-eligibility",
  closureRequests: "/api/v1/organizations/current/closure-requests",
  organizationMembers: "/api/v1/organizations/current/members",
  organizationInvitations: "/api/v1/organizations/current/invitations",
  invitations: "/api/v1/invitations",
  pendingRepresentativeTransfer: "/api/v1/organizations/current/representative-transfers/pending",
} as const;
