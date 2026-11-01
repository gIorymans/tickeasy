import { IDENTITY_API_PATHS, IS_IDENTITY_MOCK } from "@/config/identity";
import { identityDataRequest } from "@/lib/identity/client";
import { withMockLatency } from "@/mocks/mock-utils";
import {
    mockDeletionEligibility,
    mockGetProfile,
    mockProfileLatencyMs,
    mockSaveAvatar,
    mockSavePassword,
    mockSaveProfile,
} from "@/mocks/profile.mock";
import type {
    DeletionEligibility,
    IdentityDeletionEligibilityDto,
    ProfileDto,
    ProfileInput,
} from "@/types/profile";
import type { AccountDto, IdentityAccountDto } from "@/types/account";

interface IdentityProfileAccountDto extends IdentityAccountDto {
    hasPassword: boolean;
    googleLinked: boolean;
}

function toLegacyAccount(dto: IdentityProfileAccountDto): AccountDto {
    return {
        id: dto.id,
        email: dto.email,
        display_name: dto.displayName,
        full_name: dto.fullName,
        phone: dto.phone,
        avatar_url: dto.avatarUrl,
        status: dto.status === "ACTIVE" ? "ACTIVE" : "INACTIVE",
    };
}

function toProfile(dto: IdentityProfileAccountDto): ProfileDto {
    return {
        account: toLegacyAccount(dto),
        preferred_language: "vi",
        phone_verified: false,
        has_password: dto.hasPassword,
        linked_methods: [
            ...(dto.hasPassword ? (["EMAIL"] as const) : []),
            ...(dto.googleLinked ? (["GOOGLE"] as const) : []),
        ],
    };
}

/** Reads the signed-in account's editable profile and linked authentication methods. */
export async function fetchProfile(): Promise<ProfileDto> {
    return (
        IS_IDENTITY_MOCK
            ? await withMockLatency(mockGetProfile, undefined, mockProfileLatencyMs())
            : { data: toProfile(await identityDataRequest<IdentityProfileAccountDto>(IDENTITY_API_PATHS.currentAccount)) }
    ).data;
}

/** Saves names and preferred language; phone/email updates require a separate verified challenge. */
export async function saveProfile(input: ProfileInput): Promise<ProfileDto> {
    return (
        IS_IDENTITY_MOCK
            ? await withMockLatency(() => mockSaveProfile(input))
            : { data: toProfile(await identityDataRequest<IdentityProfileAccountDto>(IDENTITY_API_PATHS.currentAccount, {
                  method: "PATCH",
                  body: JSON.stringify({
                      ...(Object.hasOwn(input, "display_name") ? { displayName: input.display_name } : {}),
                      ...(Object.hasOwn(input, "full_name") ? { fullName: input.full_name } : {}),
                      ...(Object.hasOwn(input, "phone") ? { phone: input.phone } : {}),
                  }),
              })) }
    ).data;
}

function readFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}

/** Uploads a multipart avatar or removes it; mock data URLs never leave the current tab. */
export async function saveAvatar(file: File | null): Promise<ProfileDto> {
    if (IS_IDENTITY_MOCK) {
        const url = file ? await readFile(file) : null;
        return (await withMockLatency(() => mockSaveAvatar(url))).data;
    }
    const body = new FormData();
    if (file) {
        body.append("file", file);
        body.append("avatar", file);
    }
    await identityDataRequest<{ avatarKey?: string; avatarUrl?: string; deleted?: boolean }>(IDENTITY_API_PATHS.avatar, {
            method: file ? "PUT" : "DELETE",
            ...(file ? { body } : {}),
        });
    return fetchProfile();
}

/** Changes/adds the password; the gateway must revoke the account's other sessions (rule 2.1). */
export async function savePassword(
    currentPassword: string,
    newPassword: string,
): Promise<ProfileDto> {
    return (
        IS_IDENTITY_MOCK
            ? await withMockLatency(() =>
                  mockSavePassword(currentPassword, newPassword),
              )
            : { data: await (async () => {
                await identityDataRequest<{ passwordUpdated: boolean }>(IDENTITY_API_PATHS.password, {
                  method: "PUT",
                  body: JSON.stringify({
                      currentPassword: currentPassword || null,
                      newPassword,
                  }),
                });
                return fetchProfile();
              })() }
    ).data;
}

/** Reads deletion blockers from the gateway rather than deriving eligibility from client data. */
export async function fetchDeletionEligibility(): Promise<DeletionEligibility> {
    return (
        IS_IDENTITY_MOCK
            ? await withMockLatency(mockDeletionEligibility)
            : { data: toDeletionEligibility(await identityDataRequest<IdentityDeletionEligibilityDto>(IDENTITY_API_PATHS.deletionEligibility)) }
    ).data;
}

function toDeletionEligibility(dto: IdentityDeletionEligibilityDto): DeletionEligibility {
    const codes = new Set(dto.reasons.map((reason) => reason.code));
    return {
        upcoming_valid_tickets: codes.has("HAS_UPCOMING_VALID_TICKETS") ? 1 : 0,
        pending_refunds: codes.has("HAS_PENDING_REFUNDS") ? 1 : 0,
        is_organization_representative: codes.has("IS_ORGANIZATION_REPRESENTATIVE"),
    };
}

/** Deletes and anonymizes the current account without an OTP step (D8). */
export async function deleteCurrentAccount(): Promise<void> {
    await identityDataRequest<{ deleted: boolean }>(IDENTITY_API_PATHS.currentAccount, {
        method: "DELETE",
        body: JSON.stringify({ reason: null }),
    });
}
