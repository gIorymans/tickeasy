"use client";

import { useTranslations } from "next-intl";
import { AdminCode, AdminDateTime, AdminEmptyValue } from "@/components/admin/ui/admin-cells";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { Link } from "@/i18n/navigation";
import type { OrganizationDetailDto } from "@/types/admin";
import { DetailField, DetailFields, DetailSection } from "@/components/admin/ui/admin-detail-section";
import { OrganizationLogo } from "./organization-logo";

type OrganizationProp = { organization: OrganizationDetailDto };

/** Legal identity of the organization, read-only (changes go through the legal change queue). */
export function LegalSection({ organization }: OrganizationProp) {
  const t = useTranslations("AdminOrganizationDetail.legal");
  const tType = useTranslations("AdminOrganizations.orgType");
  return (
    <DetailSection title={t("title")}>
      <DetailFields>
        <DetailField label={t("legalName")}>{organization.legal_name}</DetailField>
        <DetailField label={t("orgType")}>{tType(organization.org_type)}</DetailField>
        <DetailField label={t("taxCode")}>
          {organization.tax_code ? <AdminCode value={organization.tax_code} /> : <AdminEmptyValue />}
        </DetailField>
        <DetailField label={t("address")}>{organization.address ?? <AdminEmptyValue />}</DetailField>
        <DetailField label={t("representative")}>
          {organization.representative ? (
            <>
              <span className="block">{organization.representative.name}</span>
              <span className="block text-admin-body-sm text-admin-ink-muted">{organization.representative.email}</span>
            </>
          ) : (
            <AdminEmptyValue />
          )}
        </DetailField>
        <DetailField label={t("createdAt")}>
          <AdminDateTime value={organization.created_at} />
        </DetailField>
        <DetailField label={t("verifiedAt")}>
          <AdminDateTime value={organization.verified_at} />
        </DetailField>
      </DetailFields>
    </DetailSection>
  );
}

export function ContactSection({ organization }: OrganizationProp) {
  const t = useTranslations("AdminOrganizationDetail.contact");
  return (
    <DetailSection title={t("title")}>
      <DetailFields>
        <DetailField label={t("email")}>{organization.contact_email ?? <AdminEmptyValue />}</DetailField>
        <DetailField label={t("phone")}>{organization.contact_phone ?? <AdminEmptyValue />}</DetailField>
      </DetailFields>
    </DetailSection>
  );
}

/** The account that receives payouts, shown exactly as stored. */
export function PayoutSection({ organization }: OrganizationProp) {
  const t = useTranslations("AdminOrganizationDetail.payout");
  const account = organization.payout_account;
  return (
    <DetailSection title={t("title")}>
      {account ? (
        <DetailFields>
          <DetailField label={t("bank")}>{account.bank_name ?? <AdminEmptyValue />}</DetailField>
          <DetailField label={t("accountNumber")}>
            <AdminCode value={account.account_number} />
          </DetailField>
          <DetailField label={t("accountHolder")}>{account.account_holder}</DetailField>
        </DetailFields>
      ) : (
        <p className="text-admin-body-md text-admin-ink-muted">{t("none")}</p>
      )}
    </DetailSection>
  );
}

/** Public display name, logo and description, plus the content an admin has taken down. */
export function DisplaySection({ organization }: OrganizationProp) {
  const t = useTranslations("AdminOrganizationDetail.display");
  const tDetail = useTranslations("AdminOrganizationDetail");
  const { formatDateTime } = useAdminFormatters();
  const sameAsLegal = organization.display_name === organization.legal_name;
  return (
    <DetailSection title={t("title")}>
      <div className="flex flex-col gap-admin-lg">
        <DetailFields>
          <DetailField label={t("displayName")}>
            <span className="block">{organization.display_name}</span>
            {sameAsLegal && <span className="block text-admin-body-sm text-admin-ink-muted">{t("sameAsLegal")}</span>}
          </DetailField>
          <DetailField label={t("logo")}>
            {organization.logo_url ? (
              <OrganizationLogo
                url={organization.logo_url}
                name={organization.display_name}
                alt={tDetail("logoAlt", { name: organization.display_name })}
              />
            ) : (
              <span className="text-admin-ink-muted">{t("noLogo")}</span>
            )}
          </DetailField>
          <DetailField label={t("description")}>
            {organization.description ?? <span className="text-admin-ink-muted">{t("noDescription")}</span>}
          </DetailField>
        </DetailFields>
        {organization.display_removals.length > 0 && (
          <div className="flex flex-col gap-admin-sm border-t border-admin-border pt-admin-md">
            <h3 className="text-admin-label-md text-admin-ink-muted">{t("removalsTitle")}</h3>
            <ul className="flex flex-col gap-admin-sm">
              {[...organization.display_removals].reverse().map((removal) => (
                <li key={removal.id} className="text-admin-body-md text-admin-ink">
                  <span className="block text-admin-body-sm text-admin-ink-muted">
                    {t("removalLine", {
                      field: tDetail(`fieldNames.${removal.field}`),
                      date: formatDateTime(removal.occurred_at),
                      actor: removal.actor.name,
                    })}
                  </span>
                  <span className="block break-words">{removal.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </DetailSection>
  );
}

/** Own fee rate against the platform rate, linking to the fee rate screen where it is edited. */
export function FeeSection({ organization }: OrganizationProp) {
  const t = useTranslations("AdminOrganizationDetail.fee");
  const { formatFeeRate, formatDateTime } = useAdminFormatters();
  const hasOwnRate = organization.fee_rate_bp !== null;
  return (
    <DetailSection
      title={t("title")}
      action={
        <Link href={ADMIN_ROUTES.feeRates} className={adminButtonVariants({ variant: "ghost" })}>
          {t("manage")}
        </Link>
      }
    >
      <div className="flex flex-col gap-admin-md">
        <DetailFields>
          <DetailField label={t("own")}>
            {organization.fee_rate_bp !== null ? (
              <span className="text-admin-number-md">
                {formatFeeRate(organization.fee_rate_bp)}
                <span className="ml-admin-sm text-admin-body-sm text-admin-ink-muted">{t("applied")}</span>
              </span>
            ) : (
              <span className="text-admin-ink-muted">{t("usesDefault")}</span>
            )}
          </DetailField>
          <DetailField label={t("default")}>
            {organization.default_fee_rate_bp === null ? (
              <AdminEmptyValue />
            ) : (
              <span className="text-admin-number-md">
                {formatFeeRate(organization.default_fee_rate_bp)}
                {!hasOwnRate && (
                  <span className="ml-admin-sm text-admin-body-sm text-admin-ink-muted">{t("applied")}</span>
                )}
              </span>
            )}
          </DetailField>
          {organization.fee_rate_note && <DetailField label={t("note")}>{organization.fee_rate_note}</DetailField>}
        </DetailFields>
        {organization.fee_rate_updated_at && organization.fee_rate_updated_by && (
          <p className="text-admin-body-sm text-admin-ink-muted">
            {t("updated", {
              date: formatDateTime(organization.fee_rate_updated_at),
              name: organization.fee_rate_updated_by.name,
            })}
          </p>
        )}
      </div>
    </DetailSection>
  );
}
