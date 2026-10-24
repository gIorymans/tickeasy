"use client";
import { useState } from "react";
import { useLocale } from "next-intl";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { promotionDiscount } from "@/lib/organization/promotions";
import type { OrgPromotionsDto, VoucherValues } from "@/types/org-promotions";
import { TicketField, TicketNumberField } from "../event-creator/ticketing-fields";
import { CREATOR_INPUT } from "../event-creator/creator-fields";
import { usePromotionsCopy } from "./promotions-copy";

/** Interactive illustration caps the organizer discount and computes fees only on paid VND. */
export function VoucherExample({ data, values, showFinance }: { data: OrgPromotionsDto; values: VoucherValues; showFinance: boolean }) {
  const t = usePromotionsCopy(); const f = useOrgFormatters(); const locale = useLocale() === "en" ? "en" : "vi";
  const [classId, setClassId] = useState(data.ticket_classes[0]?.id ?? ""); const [quantity, setQuantity] = useState<number | null>(1);
  const ticket = data.ticket_classes.find((item) => item.id === classId);
  const validQuantity = quantity !== null && Number.isSafeInteger(quantity) && quantity > 0 && quantity <= (ticket?.maxPerOrder ?? 0);
  const subtotal = validQuantity ? (ticket?.price ?? 0) * quantity : 0;
  const eligible = values.scope === "EVENT" || values.ticket_class_ids.includes(classId);
  const minimumMet = subtotal >= (values.minimum_order_amount ?? 0);
  const validCap = values.discount_type !== "PERCENTAGE" || (values.max_discount_amount !== null && Number.isSafeInteger(values.max_discount_amount) && values.max_discount_amount > 0);
  const discount = eligible && minimumMet && validCap ? promotionDiscount(subtotal, values.discount_type, values.discount_value, values.max_discount_amount) : 0;
  const paid = subtotal - discount;
  return <aside aria-labelledby="voucher-example-title" className="flex min-w-0 flex-col gap-lg border-t border-border pt-lg"><h3 id="voucher-example-title" className="text-headline-sm">{t.example}</h3><p className="text-body-sm text-ink-muted">{t.sponsor}</p><TicketField id="example-class" label={t.exampleClass}><select id="example-class" className={CREATOR_INPUT} value={classId} onChange={(event) => setClassId(event.target.value)}>{data.ticket_classes.map((item) => <option key={item.id} value={item.id}>{item.name[locale]}</option>)}</select></TicketField><TicketNumberField id="example-quantity" label={t.exampleQuantity} value={quantity} onChange={setQuantity} error={!validQuantity ? `${t.errors.positive} ${t.cap}: ${ticket?.maxPerOrder ?? 0}.` : undefined} />
    <dl className="flex flex-col gap-md text-body-sm tabular-nums" aria-live="polite"><div className="flex justify-between gap-lg"><dt>{t.gross}</dt><dd className="text-right">{f.formatMoney(subtotal)}</dd></div><div className="flex justify-between gap-lg"><dt>{t.reduction}</dt><dd className="text-right">{f.formatDeduction(discount)}</dd></div><div className="flex justify-between gap-lg border-t-2 border-border-strong pt-lg text-price-md"><dt>{t.payable}</dt><dd className="text-right">{f.formatMoney(paid)}</dd></div>{showFinance && data.fee_rate_bp !== null && <div className="flex justify-between gap-lg"><dt>{t.fee} ({f.formatRateBp(data.fee_rate_bp)})</dt><dd className="text-right">{f.formatMoney(Math.floor(paid * data.fee_rate_bp / 10_000))}</dd></div>}</dl>
    {!eligible && <p className="text-body-sm text-warning">{t.scopeHint}</p>}{!minimumMet && <p className="text-body-sm text-warning">{t.minimumHint}</p>}<p className="text-body-sm text-ink-subtle">{t.previewHint}</p><p className="text-body-sm text-ink-subtle">{t.oneCode}</p>
  </aside>;
}
