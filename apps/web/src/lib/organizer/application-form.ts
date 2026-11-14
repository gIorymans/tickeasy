import { z } from "zod";
import { EMAIL_PATTERN, ID_CARD_NUMBER_PATTERN, PHONE_PATTERN } from "@/lib/validation/contact-patterns";
import type { Account } from "@/types/account";
import type {
  ApplicationFieldKey,
  ApplicationStatus,
  OrganizerApplication,
  OrganizerType,
} from "@/types/organizer-application";

/**
 * Issue messages are keys of the `OrganizerRegistration.errors` messages, translated by the UI,
 * so the same schema serves both languages.
 */
export type ApplicationIssueKey =
  | "required"
  | "documentRequired"
  | "selectRequired"
  | "tooLong"
  | "taxCodeFormat"
  /** Returned by the gateway on submit, not by the schema. */
  | "taxCodeTaken"
  | "idNumberFormat"
  | "emailFormat"
  | "phoneFormat"
  | "phoneNotVerified"
  | "bankAccountFormat"
  | "contractNotAccepted";

/** Vietnamese tax codes: 10 digits, 10 digits plus a 3-digit branch suffix, or a 12-digit personal ID. */
const TAX_CODE_PATTERN = /^(\d{10}(-\d{3})?|\d{12})$/;
const BANK_ACCOUNT_PATTERN = /^\d{6,20}$/;

export const NAME_MAX_LENGTH = 200;
export const DISPLAY_NAME_MAX_LENGTH = 100;
export const DESCRIPTION_MAX_LENGTH = 1000;

/** Types an issue message as one of the translated keys. */
const issue = (key: ApplicationIssueKey) => key;

const requiredText = (max: number) =>
  z.string().trim().min(1, issue("required")).max(max, issue("tooLong"));

const patternText = (pattern: RegExp, key: ApplicationIssueKey) =>
  z.string().trim().min(1, issue("required")).regex(pattern, issue(key));

/**
 * Identity returns the ID card and bank account numbers masked (`********2345`). Left as they
 * are, they mean "keep the saved number": the save request omits them. A new value must still
 * match the full format.
 */
const MASKED_SAVED_VALUE = /^\*+\d{4}$/;
const sensitiveText = (pattern: RegExp, key: ApplicationIssueKey) =>
  z
    .string()
    .trim()
    .min(1, issue("required"))
    .refine((value) => pattern.test(value) || MASKED_SAVED_VALUE.test(value), issue(key));

const documentRef = z.object({ key: z.string(), fileName: z.string(), contentType: z.string() }).nullable();

export const applicationFormSchema = z
  .object({
    orgType: z.enum(["INDIVIDUAL", "BUSINESS"]),
    legalName: requiredText(NAME_MAX_LENGTH),
    taxCode: patternText(TAX_CODE_PATTERN, "taxCodeFormat"),
    idCardFront: documentRef,
    idCardBack: documentRef,
    householdLicense: documentRef,
    businessLicense: documentRef,
    representativeName: requiredText(NAME_MAX_LENGTH),
    representativeIdNumber: sensitiveText(ID_CARD_NUMBER_PATTERN, "idNumberFormat"),
    address: requiredText(NAME_MAX_LENGTH),
    cityCode: requiredText(50),
    contactEmail: patternText(EMAIL_PATTERN, "emailFormat"),
    phone: patternText(PHONE_PATTERN, "phoneFormat"),
    phoneVerified: z.boolean(),
    bankCode: z.string().min(1, issue("selectRequired")),
    bankAccountNumber: sensitiveText(BANK_ACCOUNT_PATTERN, "bankAccountFormat"),
    bankAccountHolder: requiredText(NAME_MAX_LENGTH),
    displayName: requiredText(DISPLAY_NAME_MAX_LENGTH),
    logo: documentRef,
    description: z.string().max(DESCRIPTION_MAX_LENGTH, issue("tooLong")),
    acceptedContractVersion: z.string().nullable(),
  })
  .superRefine((form, context) => {
    const require = (field: ApplicationFieldKey | "acceptedContractVersion", key: ApplicationIssueKey) =>
      context.addIssue({ code: "custom", path: [field], message: key });

    // CCCD of the individual, or of the company's legal representative (rule 3.1 table).
    if (!form.idCardFront) require("idCardFront", "documentRequired");
    if (!form.idCardBack) require("idCardBack", "documentRequired");
    if (form.orgType === "BUSINESS" && !form.businessLicense) require("businessLicense", "documentRequired");
    if (!form.acceptedContractVersion) require("acceptedContractVersion", "contractNotAccepted");
  });

export type ApplicationFormValues = z.infer<typeof applicationFormSchema>;

export const APPLICATION_STEPS = ["legal", "representative", "payout", "display", "contract"] as const;
export type ApplicationStep = (typeof APPLICATION_STEPS)[number];

/** Form key validated on each step; `acceptedContractVersion` is the contract step's checkbox. */
export type StepFieldKey = ApplicationFieldKey | "acceptedContractVersion";

/**
 * Fields of each step, in on-screen order. The CCCD sits with the legal documents of an
 * individual, and with the legal representative of a company (rule 3.1 table).
 */
export function getStepFields(step: ApplicationStep, orgType: OrganizerType): StepFieldKey[] {
  switch (step) {
    case "legal":
      return orgType === "INDIVIDUAL"
        ? ["orgType", "legalName", "taxCode", "idCardFront", "idCardBack", "householdLicense"]
        : ["orgType", "legalName", "taxCode", "businessLicense"];
    case "representative":
      return orgType === "INDIVIDUAL"
        ? ["representativeName", "representativeIdNumber", "address", "cityCode", "contactEmail", "phone"]
        : ["representativeName", "representativeIdNumber", "idCardFront", "idCardBack", "address", "cityCode", "contactEmail", "phone"];
    case "payout":
      return ["bankCode", "bankAccountNumber", "bankAccountHolder"];
    case "display":
      return ["displayName", "logo", "description"];
    case "contract":
      return ["acceptedContractVersion"];
  }
}

/** Step that shows a field, used to jump to a field named in an error or a correction request. */
export function getFieldStep(field: StepFieldKey, orgType: OrganizerType): ApplicationStep {
  return APPLICATION_STEPS.find((step) => getStepFields(step, orgType).includes(field)) ?? "legal";
}

export interface StepIssue {
  field: StepFieldKey;
  key: ApplicationIssueKey;
}

/** Problems left on one step, first one per field, in on-screen order. */
export function getStepIssues(step: ApplicationStep, values: ApplicationFormValues): StepIssue[] {
  const result = applicationFormSchema.safeParse(values);
  if (result.success) return [];
  const fields = getStepFields(step, values.orgType);
  const byField = new Map<StepFieldKey, ApplicationIssueKey>();
  for (const problem of result.error.issues) {
    const field = problem.path[0] as StepFieldKey;
    if (fields.includes(field) && !byField.has(field)) byField.set(field, problem.message as ApplicationIssueKey);
  }
  return fields.flatMap((field) => {
    const key = byField.get(field);
    return key ? [{ field, key }] : [];
  });
}

/** Statuses where the applicant may still edit (a draft, or the fields the admin reopened). */
export function isApplicationEditable(status: ApplicationStatus): boolean {
  return status === "DRAFT" || status === "NEEDS_INFO";
}

/** Statuses during which a new application is refused: one is already being handled (rule 3.1). */
export function isApplicationInReview(status: ApplicationStatus): boolean {
  return status === "SUBMITTED" || status === "REVIEWING";
}

/** Statuses after which the applicant may apply again, without limit (rule 3.4). */
export function canReapply(status: ApplicationStatus): boolean {
  return status === "REJECTED" || status === "EXPIRED";
}

/**
 * While NEEDS_INFO only the fields the admin named are open; the rest stay locked (rule 3.4).
 * The verified-phone flag follows the phone field.
 */
export function getLockedFields(application: OrganizerApplication | null): ReadonlySet<StepFieldKey> | null {
  if (application?.status !== "NEEDS_INFO") return null;
  const open = new Set<StepFieldKey>(application.requestedCorrections.map((item) => item.field));
  const all: StepFieldKey[] = APPLICATION_STEPS.flatMap((step) => [
    ...getStepFields(step, "INDIVIDUAL"),
    ...getStepFields(step, "BUSINESS"),
  ]);
  // Identity requires accepting the current contract on every submission, corrections included,
  // and the contract may have a newer version than the one accepted before.
  open.add("acceptedContractVersion");
  return new Set(all.filter((field) => !open.has(field)));
}

/** Blank application, with the representative and contact details prefilled from the account. */
export function createEmptyForm(account: Pick<Account, "fullName" | "email" | "phone">): ApplicationFormValues {
  return {
    orgType: "INDIVIDUAL",
    legalName: "",
    taxCode: "",
    idCardFront: null,
    idCardBack: null,
    householdLicense: null,
    businessLicense: null,
    representativeName: account.fullName ?? "",
    representativeIdNumber: "",
    address: "",
    cityCode: "",
    contactEmail: account.email,
    phone: account.phone ?? "",
    phoneVerified: true,
    bankCode: "",
    bankAccountNumber: "",
    bankAccountHolder: "",
    displayName: "",
    logo: null,
    description: "",
    acceptedContractVersion: null,
  };
}
