"use client";

import Image from "next/image";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useOrgWorkspace } from "../org-workspace-context";
import { StatusTag } from "../ui/status-tag";
import { SkeletonBlock } from "../ui/skeleton-block";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { LEGAL_FIELD_LABELS, profileErrorMessage } from "@/lib/organization/profile";
import { fetchProfileDocument } from "@/services/org-profile-service";
import type { OrgLegalValues, OrgProfileData, ProfileDocument } from "@/types/org-profile";
import { LegalChangeForm } from "./legal-change-form";
import { ProfileDialog } from "./profile-dialog";

/** All managers can read legal/payout details; only representatives receive document metadata. */
export function LegalSection({ data, refresh }: { data: OrgProfileData; refresh: () => Promise<void> }) {
  const { can } = useOrgWorkspace();
  const { formatTableDateTime } = useOrgFormatters();
  const [editing, setEditing] = useState(false);
  const [document, setDocument] = useState<ProfileDocument | null>(null);
  const representative = can("representativeActions");
  const blocked = !!data.change_request || !!data.closure || !!(data.transfer && data.transfer.status !== "COMPLETED");
  return <section aria-labelledby="org-legal-heading" className="flex flex-col gap-xl bg-surface p-lg sm:p-xl">
    <div className="flex flex-wrap items-baseline gap-md"><h2 id="org-legal-heading" className="text-headline-md">Pháp lý và tài khoản nhận tiền</h2><span className="text-label-sm text-ink-subtle">Chỉ Người đại diện được yêu cầu thay đổi</span></div>
    <p className="text-body-sm text-ink-muted">Thông tin đang có hiệu lực, chỉ đọc. Mã số thuế không thể thay đổi.</p>
    <dl className="grid max-w-reading-max gap-lg text-body-md sm:grid-cols-2">
      <ReadOnly label="Loại hình" value={data.org_type === "BUSINESS" ? "Doanh nghiệp / Tổ chức" : "Cá nhân / Hộ kinh doanh"} />
      <ReadOnly label="Mã số thuế" value={data.tax_code} code />
      {(Object.keys(LEGAL_FIELD_LABELS) as (keyof OrgLegalValues)[]).map((key) => <ReadOnly key={key} label={LEGAL_FIELD_LABELS[key]} value={data.legal[key]} code={key === "bank_account_number"} />)}
    </dl>
    {data.change_request && <div className="flex flex-col gap-md bg-info-surface p-lg">
      <div className="flex flex-wrap items-center gap-md"><h3 className="text-label-lg">Yêu cầu thay đổi đang chờ</h3><StatusTag tone="waiting">Chờ duyệt</StatusTag></div>
      <p className="text-body-sm">Gửi lúc {formatTableDateTime(data.change_request.submitted_at)}. Thông tin cũ tiếp tục có hiệu lực đến khi được duyệt.</p>
      <dl className="flex flex-col gap-sm text-body-sm">{(Object.keys(LEGAL_FIELD_LABELS) as (keyof OrgLegalValues)[]).filter((key) => data.change_request?.values[key] !== data.legal[key]).map((key) => <div key={key}><dt className="text-label-md">{LEGAL_FIELD_LABELS[key]} đề xuất</dt><dd className="break-words">{data.change_request?.values[key] ?? "Chưa có"}</dd></div>)}</dl>
      <p className="break-words text-body-sm">Lý do: {data.change_request.reason}</p>
      {!!data.change_request.document_keys.length && <p className="text-body-sm">Đã gửi giấy tờ chứng minh để duyệt.</p>}
    </div>}
    {representative && <div><Button variant="secondary" size="compact" disabled={blocked} onClick={() => setEditing(true)}>Yêu cầu thay đổi</Button>{blocked && <p className="mt-sm text-body-sm text-ink-subtle">Có yêu cầu đang chờ xử lý. Chưa thể gửi yêu cầu thay đổi mới.</p>}</div>}
    <div className="flex flex-col gap-md border-t border-border pt-xl"><h3 className="text-headline-sm">Giấy tờ pháp lý</h3><p className="text-body-sm text-ink-muted">Chỉ Người đại diện được xem. Giấy tờ được tải khi mở khung xem riêng.</p>
      {representative && (data.documents.length ? <ul className="divide-y divide-border">{data.documents.map((item) => <li key={item.key} className="flex flex-wrap items-center justify-between gap-md py-sm"><span className="break-words text-body-sm">{item.name}</span><Button variant="tertiary" size="compact" onClick={() => setDocument(item)}>Xem giấy tờ<span className="sr-only">: {item.name}</span></Button></li>)}</ul> : <p className="text-body-sm text-ink-subtle">Chưa có giấy tờ pháp lý được lưu. Gửi yêu cầu thay đổi để bổ sung giấy tờ.</p>)}
    </div>
    {editing && representative && <LegalChangeForm data={data} onClose={() => setEditing(false)} onSuccess={async () => { await refresh(); setEditing(false); }} />}
    {document && representative && <DocumentViewer document={document} onClose={() => setDocument(null)} />}
  </section>;
}

function ReadOnly({ label, value, code = false }: { label: string; value: string | null; code?: boolean }) {
  return <div className="min-w-0 border-b border-border pb-md"><dt className="text-label-md text-ink-muted">{label}</dt><dd className={`mt-xs break-words ${code ? "font-mono text-code-md" : "text-body-md"}`}>{value ?? "Chưa có thông tin"}</dd></div>;
}

function DocumentViewer({ document, onClose }: { document: ProfileDocument; onClose: () => void }) {
  const { membership } = useOrgWorkspace();
  const query = useQuery({ queryKey: ["org", "profile-document", membership.membershipId, document.key], queryFn: ({ signal }) => fetchProfileDocument(document.key, signal), retry: false, gcTime: 0, staleTime: 0 });
  return <ProfileDialog title={document.name} onClose={onClose}>
    {query.isPending && <div role="status" aria-label="Đang tải giấy tờ"><SkeletonBlock className="h-4xl w-full" /></div>}
    {query.isError && <div className="flex flex-col gap-md"><p role="alert" className="text-body-sm text-danger">{profileErrorMessage(query.error)}</p><Button variant="secondary" size="compact" onClick={() => void query.refetch()}>Thử lại</Button></div>}
    {query.data && <div className="overflow-auto rounded-md bg-neutral p-md"><Image src={query.data} width={720} height={480} alt={document.name} unoptimized className="h-auto w-full" /></div>}
  </ProfileDialog>;
}
