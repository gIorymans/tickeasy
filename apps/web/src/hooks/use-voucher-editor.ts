"use client";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { orgEventPath } from "@/config/org-routes";
import { useRouter } from "@/i18n/navigation";
import { emptyVoucher, voucherIssues } from "@/lib/organization/promotions";
import { saveOrgVoucher } from "@/services/org-promotions-service";
import type { OrgPromotionsDto, OrgVoucherDto, VoucherValues } from "@/types/org-promotions";

/** Keeps input on failed saves, blocks repeated submission and validates against current usage. */
export function useVoucherEditor(eventId: string, data: OrgPromotionsDto, initial: OrgVoucherDto | null) {
  const [values, setValues] = useState<VoucherValues>(initial ?? emptyVoucher());
  const [attempted, setAttempted] = useState(false); const client = useQueryClient(); const router = useRouter();
  const issues = voucherIssues(values, data.ticket_classes.map((item) => item.id), initial?.used_count);
  const mutation = useMutation({ mutationFn: (publish: boolean) => saveOrgVoucher(eventId, initial?.id ?? null, values, publish), onSuccess: async () => { await client.invalidateQueries({ queryKey: ["org", "promotions", eventId] }); router.push(orgEventPath(eventId, "promotions")); } });
  const patch = <Key extends keyof VoucherValues>(key: Key, value: VoucherValues[Key]) => { mutation.reset(); setValues((previous) => ({ ...previous, [key]: value })); };
  const submit = (publish: boolean) => { setAttempted(true); if (!Object.keys(issues).length && !mutation.isPending) mutation.mutate(publish); };
  return { values, patch, issues, attempted, mutation, submit };
}
