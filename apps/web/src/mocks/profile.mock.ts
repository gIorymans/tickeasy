import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type {
    DeletionEligibility,
    ProfileChallenge,
    ProfileDto,
    ProfileInput,
    VerificationPurpose,
} from "@/types/profile";
import { PROFILE_ERROR_CODES } from "@/types/profile";
import {
    MOCK_EMAIL_OTP,
    MOCK_EXPIRED_EMAIL_OTP,
    MOCK_OTP_MAX_ATTEMPTS,
} from "./auth.mock";
import {
    findMockAccount,
    MOCK_GOOGLE_ACCOUNT,
    removeMockAccount,
    saveMockAccount,
} from "./mock-accounts";
import { clearMockSessionCookie, readMockCookie } from "./mock-utils";
import {
    mockGetCurrentAccount,
    mockUpdateCurrentAccount,
} from "./session.mock";

interface ProfileExtras {
    preferred_language: "vi" | "en";
    verified_phone: string | null;
    has_password: boolean;
}
interface StoredChallenge extends ProfileChallenge {
    account_id: string;
    expires_at: number;
    resend_at: number;
    attempts_left: number;
}
const envelope = <T>(data: T): ApiResponse<T> => ({ data, meta: {} });
const extrasKey = () =>
    `tickeasy_mock_profile_extras:${mockGetCurrentAccount().data.id}`;
const challengeKey = (id: string) => `tickeasy_mock_profile_challenge:${id}`;

/** Cookie the dev page `/dev/mock` writes to pick what the profile endpoints answer. */
export const MOCK_PROFILE_COOKIE = "tickeasy_mock_profile_scenario";

export type MockProfileScenario =
    | "tickets"
    | "clear"
    | "refunds"
    | "representative"
    | "all-blockers"
    | "check-error"
    | "slow"
    | "load-error";

export const MOCK_PROFILE_SCENARIOS: {
    scenario: MockProfileScenario;
    label: string;
}[] = [
    { scenario: "tickets", label: "Còn 2 vé hợp lệ của suất chưa diễn ra (mặc định)" },
    { scenario: "clear", label: "Không còn ràng buộc, xóa được tài khoản" },
    { scenario: "refunds", label: "Còn 1 yêu cầu hoàn tiền đang xử lý" },
    { scenario: "representative", label: "Là Người đại diện của tổ chức" },
    { scenario: "all-blockers", label: "Cả ba ràng buộc cùng lúc" },
    { scenario: "check-error", label: "Kiểm tra điều kiện xóa bị lỗi kết nối" },
    { scenario: "slow", label: "Hồ sơ tải chậm (4 giây, xem trạng thái đang tải)" },
    { scenario: "load-error", label: "Hồ sơ tải lỗi" },
];

const SLOW_LATENCY_MS = 4_000;

function readScenario(): MockProfileScenario {
    const value = readMockCookie(MOCK_PROFILE_COOKIE);
    return (
        MOCK_PROFILE_SCENARIOS.find((item) => item.scenario === value)
            ?.scenario ?? "tickets"
    );
}

/** Simulated latency of the profile read for the current scenario; undefined keeps the default. */
export function mockProfileLatencyMs(): number | undefined {
    return readScenario() === "slow" ? SLOW_LATENCY_MS : undefined;
}

export function mockGetProfile(): ApiResponse<ProfileDto> {
    const account = mockGetCurrentAccount().data;
    if (readScenario() === "load-error") {
        throw new ApiError(API_ERROR_CODES.network, "Profile unavailable", 503);
    }
    const entry = findMockAccount(account.email);
    const extras: ProfileExtras = JSON.parse(
        sessionStorage.getItem(extrasKey()) ?? "null",
    ) ?? {
        preferred_language: "vi",
        verified_phone: null,
        has_password: Boolean(entry?.password),
    };
    const isGoogle = account.id === MOCK_GOOGLE_ACCOUNT.id;
    return envelope({
        account,
        preferred_language: extras.preferred_language,
        phone_verified: Boolean(
            account.phone && extras.verified_phone === account.phone,
        ),
        has_password: extras.has_password,
        linked_methods: [
            ...(extras.has_password ? ["EMAIL" as const] : []),
            ...(isGoogle ? ["GOOGLE" as const] : []),
        ],
    });
}

function saveExtras(patch: Partial<ProfileExtras>): void {
    const profile = mockGetProfile().data;
    sessionStorage.setItem(
        extrasKey(),
        JSON.stringify({
            preferred_language: profile.preferred_language,
            verified_phone: profile.phone_verified
                ? profile.account.phone
                : null,
            has_password: profile.has_password,
            ...patch,
        }),
    );
}

function syncAccount(): void {
    const account = mockGetCurrentAccount().data;
    const entry = findMockAccount(account.email);
    if (entry) saveMockAccount({ ...entry, account });
}

/** Saves optional profile names and the language preference; keeps verified contact unchanged. */
export function mockSaveProfile(input: ProfileInput): ApiResponse<ProfileDto> {
    mockUpdateCurrentAccount({
        display_name: input.display_name,
        full_name: input.full_name,
    });
    saveExtras({ preferred_language: input.preferred_language });
    syncAccount();
    return mockGetProfile();
}

/** Persists an avatar data URL only in this mock tab; production stores a MinIO object key. */
export function mockSaveAvatar(url: string | null): ApiResponse<ProfileDto> {
    mockUpdateCurrentAccount({ avatar_url: url });
    syncAccount();
    return mockGetProfile();
}

/** Checks the current password for email accounts and lets Google accounts add their first one. */
export function mockSavePassword(
    currentPassword: string,
    password: string,
): ApiResponse<ProfileDto> {
    const profile = mockGetProfile().data;
    const entry = findMockAccount(profile.account.email);
    if (profile.has_password && currentPassword !== entry?.password)
        throw new ApiError(
            PROFILE_ERROR_CODES.currentPasswordInvalid,
            "Wrong current password",
            422,
        );
    saveMockAccount({
        account: profile.account,
        emailVerified: true,
        isPlatformAdmin: entry?.isPlatformAdmin ?? false,
        password,
    });
    saveExtras({ has_password: true });
    return mockGetProfile();
}

/** Mirrors all three deletion constraints. Rechecked again immediately before deletion. */
export function mockDeletionEligibility(): ApiResponse<DeletionEligibility> {
    mockGetCurrentAccount();
    const scenario = readScenario();
    if (scenario === "check-error")
        throw new ApiError(API_ERROR_CODES.network, "Eligibility unavailable", 503);
    const all = scenario === "all-blockers";
    // The default buyer holds upcoming tickets (see the ticket mocks), unless a scenario says otherwise.
    const hasTickets = all || !["clear", "refunds", "representative"].includes(scenario);
    return envelope({
        upcoming_valid_tickets: hasTickets ? 2 : 0,
        pending_refunds: all || scenario === "refunds" ? 1 : 0,
        is_organization_representative: all || scenario === "representative",
    });
}

function assertCanDelete(): void {
    const eligibility = mockDeletionEligibility().data;
    if (
        eligibility.upcoming_valid_tickets ||
        eligibility.pending_refunds ||
        eligibility.is_organization_representative
    )
        throw new ApiError(
            PROFILE_ERROR_CODES.deletionBlocked,
            "Resolve obligations first",
            409,
        );
}

/** Issues a purpose-bound code; `123456` succeeds, `000000` is expired, five wrong attempts lock it. */
export function mockSendProfileCode(
    purpose: VerificationPurpose,
    target: string,
    previousId?: string,
): ApiResponse<ProfileChallenge> {
    const profile = mockGetProfile().data;
    if (purpose === "DELETE_ACCOUNT") assertCanDelete();
    if (purpose === "EMAIL") {
        if (target === profile.account.email)
            throw new ApiError(
                PROFILE_ERROR_CODES.sameEmail,
                "Email unchanged",
                422,
            );
        if (findMockAccount(target))
            throw new ApiError(API_ERROR_CODES.emailTaken, "Email taken", 409);
    }
    if (previousId) {
        const previous: StoredChallenge | null = JSON.parse(
            sessionStorage.getItem(challengeKey(previousId)) ?? "null",
        );
        if (
            previous &&
            previous.account_id === profile.account.id &&
            Date.now() < previous.resend_at
        )
            throw new ApiError(
                PROFILE_ERROR_CODES.resendTooSoon,
                "Resend too soon",
                429,
            );
        sessionStorage.removeItem(challengeKey(previousId));
    }
    const challenge: StoredChallenge = {
        id: crypto.randomUUID(),
        account_id: profile.account.id,
        target: purpose === "DELETE_ACCOUNT" ? profile.account.email : target,
        purpose,
        resend_after_seconds: 60,
        expires_in_seconds: 300,
        expires_at: Date.now() + 300_000,
        resend_at: Date.now() + 60_000,
        attempts_left: MOCK_OTP_MAX_ATTEMPTS,
    };
    sessionStorage.setItem(
        challengeKey(challenge.id),
        JSON.stringify(challenge),
    );
    return envelope(challenge);
}

/** Verifies a single-use code before changing contacts or anonymizing the account. */
export function mockConfirmProfileCode(
    id: string,
    code: string,
): ApiResponse<ProfileDto | null> {
    const profile = mockGetProfile().data;
    const challenge: StoredChallenge | null = JSON.parse(
        sessionStorage.getItem(challengeKey(id)) ?? "null",
    );
    if (
        !challenge ||
        challenge.account_id !== profile.account.id ||
        code === MOCK_EXPIRED_EMAIL_OTP ||
        Date.now() > challenge.expires_at
    )
        throw new ApiError(API_ERROR_CODES.otpExpired, "Code expired", 410);
    if (challenge.attempts_left <= 0)
        throw new ApiError(
            API_ERROR_CODES.otpAttemptsExceeded,
            "Attempts exceeded",
            429,
        );
    if (code !== MOCK_EMAIL_OTP) {
        challenge.attempts_left--;
        sessionStorage.setItem(challengeKey(id), JSON.stringify(challenge));
        throw new ApiError(
            challenge.attempts_left === 0
                ? API_ERROR_CODES.otpAttemptsExceeded
                : API_ERROR_CODES.otpInvalid,
            "Wrong code",
            422,
            [{ remaining_attempts: challenge.attempts_left }],
        );
    }
    if (challenge.purpose === "DELETE_ACCOUNT") {
        assertCanDelete();
        removeMockAccount(profile.account.email);
        sessionStorage.removeItem(extrasKey());
        sessionStorage.removeItem(
            `tickeasy_mock_profile:${profile.account.id}`,
        );
        sessionStorage.removeItem("tickeasy_mock_session_account");
        clearMockSessionCookie();
        for (const key of Object.keys(sessionStorage)) {
            if (!key.startsWith("tickeasy_mock_profile_challenge:")) continue;
            const stored: StoredChallenge = JSON.parse(
                sessionStorage.getItem(key) ?? "{}",
            );
            if (stored.account_id === profile.account.id)
                sessionStorage.removeItem(key);
        }
        return envelope(null);
    }
    if (challenge.purpose === "PHONE") {
        mockUpdateCurrentAccount({ phone: challenge.target });
        saveExtras({ verified_phone: challenge.target });
    } else {
        if (findMockAccount(challenge.target))
            throw new ApiError(API_ERROR_CODES.emailTaken, "Email taken", 409);
        const entry = findMockAccount(profile.account.email);
        mockUpdateCurrentAccount({ email: challenge.target });
        if (entry)
            saveMockAccount({
                ...entry,
                account: mockGetCurrentAccount().data,
            });
        removeMockAccount(profile.account.email);
    }
    syncAccount();
    sessionStorage.removeItem(challengeKey(id));
    return mockGetProfile();
}
