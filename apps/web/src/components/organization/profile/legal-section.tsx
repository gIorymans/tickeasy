"use client";

import Image from "next/image";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Clock, Eye, FileText, Lock, Pencil } from "lucide-react";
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
import { IconButton } from "../ui/icon-button";
import { ProfileNote, ProfileSection } from "./profile-section";

/** All managers can read legal/payout details; only representatives receive document metadata. */
export function LegalSection({ data, refresh }: { data: OrgProfileData; refresh: () => Promise<void> }) {
  const { can } = useOrgWorkspace();
  const { formatTableDateTime } = useOrgFormatters();
  const [editing, setEditing] = useState(false);
  const [document, setDocument] = useState<ProfileDocument | null>(null);
  const representative = can("representativeActions");
  const blocked = !!data.change_request || !!data.closure || !!(data.transfer && data.transfer.status !== "COMPLETED");
  const legalKeys = Object.keys(LEGAL_FIELD_LABELS) as (keyof OrgLegalValues)[];
  return <ProfileSection title="Pháp lý và tài khoản nhận tiền" representativeOnly actions={representative && <IconButton icon={Pencil} label="Yêu cầu thay đổi" disabled={blocked} onClick={() => setEditing(true)} />}>
    {representative && blocked && !data.change_request && <ProfileNote icon={<Clock strokeWidth={1.75} aria-hidden="true" />}>Đang có yêu cầu khác chờ xử lý.</ProfileNote>}
    <dl className="grid gap-x-2xl gap-y-lg sm:grid-cols-2">
      <ReadOnly label="Loại hình" value={data.org_type === "BUSINESS" ? "Doanh nghiệp / Tổ chức" : "Cá nhân / Hộ kinh doanh"} />
      <ReadOnly label="Mã số thuế" value={data.tax_code} code locked />
      {legalKeys.map((key) => <ReadOnly key={key} label={LEGAL_FIELD_LABELS[key]} value={data.legal[key]} code={key === "bank_account_number"} />)}
    </dl>
    {data.change_request && <div className="flex flex-col gap-md bg-info-surface p-lg">
      <div className="flex flex-wrap items-center justify-between gap-md">
        <h3 className="flex items-center gap-sm text-label-lg"><Clock className="size-5 text-info" strokeWidth={1.75} aria-hidden="true" />Yêu cầu thay đổi</h3>
        <StatusTag tone="waiting">Chờ duyệt</StatusTag>
      </div>
      <dl className="flex flex-col gap-sm text-body-sm">{legalKeys.filter((key) => data.change_request?.values[key] !== data.legal[key]).map((key) => <div key={key} className="flex flex-wrap items-center gap-x-sm"><dt className="text-ink-muted">{LEGAL_FIELD_LABELS[key]}:</dt><dd className="flex min-w-0 flex-wrap items-center gap-x-sm break-words"><s className="text-ink-subtle">{data.legal[key] ?? "—"}</s><ArrowRight className="size-4 shrink-0" strokeWidth={1.75} aria-label="đổi thành" /><strong className="font-semibold">{data.change_request?.values[key] ?? "—"}</strong></dd></div>)}</dl>
      <p className="text-body-sm text-ink-muted">Gửi lúc {formatTableDateTime(data.change_request.submitted_at)}{data.change_request.reason && ` · ${data.change_request.reason}`}</p>
    </div>}
    {representative && <div className="flex flex-col gap-sm border-t border-border pt-lg">
      <h3 className="text-label-lg">Giấy tờ pháp lý</h3>
      {data.documents.length ? <ul className="divide-y divide-border">{data.documents.map((item) => <li key={item.key} className="flex items-center justify-between gap-md py-sm"><span className="flex min-w-0 items-center gap-sm text-body-sm"><FileText className="size-5 shrink-0 text-ink-muted" strokeWidth={1.75} aria-hidden="true" /><span className="break-words">{item.name}</span></span><Button variant="tertiary" size="compact" onClick={() => setDocument(item)}><Eye className="size-5" strokeWidth={1.75} aria-hidden="true" />Xem<span className="sr-only">: {item.name}</span></Button></li>)}</ul> : <p className="text-body-sm text-ink-subtle">Chưa có giấy tờ.</p>}
    </div>}
    {editing && representative && <LegalChangeForm data={data} onClose={() => setEditing(false)} onSuccess={async () => { await refresh(); setEditing(false); }} />}
    {document && representative && <DocumentViewer document={document} onClose={() => setDocument(null)} />}
  </ProfileSection>;
}

function ReadOnly({ label, value, code = false, locked = false }: { label: string; value: string | null; code?: boolean; locked?: boolean }) {
  return <div className="min-w-0 border-b border-border pb-md">
    <dt className="flex items-center gap-xs text-label-md text-ink-muted">{label}{locked && <Lock className="size-4" strokeWidth={1.75} aria-label="Không thể thay đổi" />}</dt>
    <dd className={`mt-xs break-words ${value ? "" : "text-ink-subtle"} ${code && value ? "font-mono text-code-md" : "text-body-md"}`}>{value || "—"}</dd>
  </div>;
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
