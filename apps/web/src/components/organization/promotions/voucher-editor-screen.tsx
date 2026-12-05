"use client";
import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useLocale } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { orgEventPath } from "@/config/org-routes";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { useOrgPromotions, useOrgVoucher } from "@/hooks/use-org-promotions";
import { useVoucherEditor } from "@/hooks/use-voucher-editor";
import type { OrgPromotionsDto, OrgVoucherDto, VoucherValues } from "@/types/org-promotions";
import { useProfileEvent } from "../event-profile/event-profile-context";
import { useOrgWorkspace } from "../org-workspace-context";
import { TicketDateField, TicketField, TicketNumberField } from "../event-creator/ticketing-fields";
import { CREATOR_INPUT } from "../event-creator/creator-fields";
import { PromotionsState } from "./promotions-state";
import { usePromotionsCopy } from "./promotions-copy";
import { VoucherExample } from "./voucher-example";

/** Dedicated create/edit route retains the surrounding event identity and active tab. */
export function VoucherEditorScreen({ voucherId = null }: { voucherId?: string | null }) {
  const event = useProfileEvent(); const query = useOrgPromotions(event.id); const voucher = useOrgVoucher(event.id, voucherId); const t = usePromotionsCopy();
  if (!query.data) return <PromotionsState loading={query.isPending} retry={() => void query.refetch()} retrying={query.isFetching} />;
  // The edit route reads its voucher from Booking rather than trusting the list loaded earlier.
  if (voucherId && voucher.data === undefined) return <PromotionsState loading={voucher.isPending} retry={() => void voucher.refetch()} retrying={voucher.isFetching} />;
  const data = query.data.data; const initial = voucherId ? voucher.data : null;
  if ((voucherId && !initial) || ["CANCELLED", "COMPLETED"].includes(event.state) || !data.ticket_classes.length) return <div className="flex flex-col items-start gap-lg"><h2 className="text-headline-md">{t.editTitle}</h2><p>{voucherId && !initial ? t.notFound : !data.ticket_classes.length ? t.noClasses : t.readOnly}</p><Link href={orgEventPath(event.id, "promotions")} className="inline-flex min-h-tap-min items-center underline underline-offset-4">{t.back}</Link></div>;
  return <VoucherEditorForm key={`${event.id}-${voucherId ?? "new"}`} data={data} initial={initial ?? null} />;
}

function VoucherEditorForm({ data, initial }: { data: OrgPromotionsDto; initial: OrgVoucherDto | null }) {
  const t = usePromotionsCopy(); const locale = useLocale() === "en" ? "en" : "vi"; const event = useProfileEvent();
  const { can } = useOrgWorkspace(); const edit = useVoucherEditor(event.id, data, initial);
  const { values, patch, mutation } = edit;
  const apiMessage = useApiErrorMessage();
  const duplicate = isApiError(mutation.error) && mutation.error.code === API_ERROR_CODES.orgVoucherCodeTaken;
  // Booking only accepts Catalog ticket type ids; report a refused id on the class picker.
  const classRejected = isApiError(mutation.error) && mutation.error.code === API_ERROR_CODES.orgVoucherTicketTypeInvalid;
  const error = (key: keyof VoucherValues) => key === "code" && duplicate ? t.duplicate : key === "ticket_class_ids" && classRejected ? t.errors.classes : edit.attempted && edit.issues[key] ? t.errors[edit.issues[key]] : undefined;
  const number = (key: "discount_value" | "max_discount_amount" | "max_usage" | "per_account_limit" | "minimum_order_amount", label: string, money = false, hint?: string, decimal = false) => <TicketNumberField id={`voucher-${key}`} label={label} value={values[key]} onChange={(value) => patch(key, value)} money={money} decimal={decimal} error={error(key)} hint={hint} />;
  const publishBlocked = event.state === "SALE_PAUSED";
  return <div className="flex min-w-0 flex-col gap-xl"><header className="flex flex-col items-start gap-md"><Link href={orgEventPath(event.id, "promotions")} className="inline-flex min-h-tap-min items-center text-label-md underline underline-offset-4">{t.back}</Link><h2 className="text-headline-md">{initial ? t.editTitle : t.createTitle}</h2></header>
    <div className="grid min-w-0 gap-xl lg:grid-cols-12"><form className="flex min-w-0 max-w-reading-max flex-col gap-xl bg-surface p-lg sm:p-xl lg:col-span-8" noValidate onSubmit={(submitEvent) => { submitEvent.preventDefault(); edit.submit(false); }}><fieldset disabled={mutation.isPending} className="flex min-w-0 flex-col gap-xl">
      <section className="flex min-w-0 flex-col gap-lg" aria-labelledby="voucher-discount-title"><h3 id="voucher-discount-title" className="text-headline-sm">{t.discount}</h3><TicketField id="voucher-code" label={t.code} error={error("code")}><input id="voucher-code" name="code" type="text" autoComplete="off" maxLength={50} value={values.code} onChange={(change) => patch("code", change.target.value)} className={CREATOR_INPUT} aria-invalid={!!error("code")} aria-describedby={error("code") ? "voucher-code-error" : undefined} /></TicketField>
      <div className="grid min-w-0 gap-lg sm:grid-cols-2"><TicketField id="voucher-type" label={t.type}><select id="voucher-type" className={CREATOR_INPUT} value={values.discount_type} onChange={(change) => patch("discount_type", change.target.value === "PERCENTAGE" ? "PERCENTAGE" : "FIXED_AMOUNT")}><option value="PERCENTAGE">{t.percentage}</option><option value="FIXED_AMOUNT">{t.fixed}</option></select></TicketField>{number("discount_value", values.discount_type === "PERCENTAGE" ? `${t.value} (%)` : t.value, values.discount_type === "FIXED_AMOUNT", undefined, values.discount_type === "PERCENTAGE")}</div>{values.discount_type === "PERCENTAGE" && number("max_discount_amount", t.maximum, true, t.capHint)}</section>
      <section className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl" aria-labelledby="voucher-conditions-title"><h3 id="voucher-conditions-title" className="text-headline-sm">{t.conditions}</h3><p className="text-body-sm text-ink-subtle">{t.timezone}</p><div className="grid min-w-0 gap-lg sm:grid-cols-2"><TicketDateField id="voucher-from" label={t.from} value={values.valid_from} onChange={(value) => patch("valid_from", value)} error={error("valid_from")} /><TicketDateField id="voucher-until" label={t.until} value={values.valid_until} onChange={(value) => patch("valid_until", value)} error={error("valid_until")} /></div><div className="grid min-w-0 gap-lg sm:grid-cols-2">{number("max_usage", t.maxUsage)}{number("per_account_limit", t.perAccount)}</div>{number("minimum_order_amount", t.minimum, true)}</section>
      <section className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl" aria-labelledby="voucher-scope-title"><h3 id="voucher-scope-title" className="text-headline-sm">{t.scope}</h3><TicketField id="voucher-scope" label={t.scope}><select id="voucher-scope" value={values.scope} className={CREATOR_INPUT} onChange={(change) => patch("scope", change.target.value === "EVENT" ? "EVENT" : "TICKET_CLASSES")}><option value="EVENT">{t.all}</option><option value="TICKET_CLASSES">{t.selectClasses}</option></select></TicketField>
      {values.scope === "TICKET_CLASSES" && <fieldset aria-describedby={error("ticket_class_ids") ? "voucher-classes-error" : undefined} className="flex min-w-0 flex-col gap-sm"><legend className="mb-sm text-label-md">{t.selectClasses}</legend>{data.ticket_classes.map((ticket) => <label key={ticket.id} className="flex min-h-tap-min items-center gap-md text-body-sm"><input type="checkbox" className="size-lg shrink-0 accent-ink" checked={values.ticket_class_ids.includes(ticket.id)} onChange={(change) => patch("ticket_class_ids", change.target.checked ? [...values.ticket_class_ids, ticket.id] : values.ticket_class_ids.filter((id) => id !== ticket.id))} />{ticket.name[locale]}</label>)}{error("ticket_class_ids") && <p id="voucher-classes-error" className="text-body-sm text-danger">{error("ticket_class_ids")}</p>}</fieldset>}
      <label className="flex min-h-tap-min items-start gap-md py-sm text-body-sm"><input type="checkbox" className="mt-xs size-lg shrink-0 accent-ink" checked={values.exclude_automatic_offers} onChange={(change) => patch("exclude_automatic_offers", change.target.checked)} /><span>{t.exclude}</span></label></section>
      <div className="flex flex-col gap-lg border-t border-border pt-xl">{mutation.isError && <p role="alert" className="text-body-sm text-danger">{duplicate ? t.duplicate : classRejected ? t.errors.classes : (apiMessage(mutation.error) ?? t.saveError)}</p>}{edit.attempted && Object.keys(edit.issues).length > 0 && <p role="alert" className="text-body-sm text-danger">{t.invalid}</p>}{publishBlocked && <p id="voucher-publish-blocked" className="bg-warning-surface p-lg text-body-sm">{t.paused}</p>}<p className="text-body-sm text-ink-subtle">{t.scheduled}</p><div className="flex flex-wrap justify-end gap-md"><Button type="submit" variant={initial?.publication === "PUBLISHED" ? "primary" : "secondary"} size="compact">{mutation.isPending && !mutation.variables ? t.saving : initial ? t.save : t.draft}</Button>{initial?.publication !== "PUBLISHED" && <Button size="compact" disabled={publishBlocked} aria-describedby={publishBlocked ? "voucher-publish-blocked" : undefined} onClick={() => edit.submit(true)}>{mutation.isPending && mutation.variables ? t.saving : t.publish}</Button>}</div></div>
    </fieldset></form><div className="min-w-0 lg:col-span-4"><VoucherExample data={data} values={values} showFinance={can("viewFinance")} /></div></div>
  </div>;
}
