"use client";
/* eslint-disable react-hooks/purity, react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Eye, MailPlus,MoreHorizontal, RotateCw, ShieldCheck, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { StatusTag } from "@/components/organization/ui/status-tag";
import { orgEventPath } from "@/config/org-routes";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { Link } from "@/i18n/navigation";
import { EVENT_STATE_TONE, toOrgEventState } from "@/lib/organization/event-state";
import { ConfirmDestructiveDialog } from "@/components/organization/ui/confirm-destructive-dialog";
import { EmptyState } from "@/components/organization/ui/empty-state";
import { IconButton } from "@/components/organization/ui/icon-button";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";
import { QUERY_KEYS } from "@/hooks/query-keys";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { staffErrorMessage } from "@/lib/organization/staff";
import { IS_STAFF_ASSIGNMENT_AVAILABLE, loadOrgStaff, submitStaffCommand } from "@/services/org-staff-service";
import type { InviteStaffValues, OrgStaffData, OrgStaffMember } from "@/types/org-staff";
import type { OrgRoleCode } from "@/types/organization";

const ROLE_LABEL: Record<OrgRoleCode, string> = { ORG_MANAGER: "Quản lý tổ chức", EVENT_MANAGER: "Quản lý sự kiện", CHECKIN_STAFF: "Nhân viên soát vé" };
const ROLE_OPTIONS: OrgRoleCode[] = ["ORG_MANAGER", "EVENT_MANAGER", "CHECKIN_STAFF"];

function initials(member: OrgStaffMember) { return (member.full_name ?? member.email).split(" ").map((part) => part[0]).join("").slice(-2).toUpperCase(); }
type StaffCommandInput = Parameters<typeof submitStaffCommand>[0];
type Notice = { tone: "success" | "error"; text: string };


export function StaffScreen({ eventId = "" }: { eventId?: string }) {
  const { membership } = useOrgWorkspace();
  const queryClient = useQueryClient();
  const canManage = membership.role === "ORG_MANAGER";
  const [data, setData] = useState<OrgStaffData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<OrgStaffMember | null>(null);
  const [manage, setManage] = useState<OrgStaffMember | null>(null);
  const [viewing, setViewing] = useState<OrgStaffMember | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [invite, setInvite] = useState<InviteStaffValues>({ email: "", role_code: "EVENT_MANAGER", event_ids: [] });
  const [notice, setNotice] = useState<Notice | null>(null);
  const organization = { id: membership.organization.id, name: membership.organization.displayName };
  const syncMembershipOnAccessError = (cause: unknown) => {
    if (isApiError(cause) && (cause.code === API_ERROR_CODES.orgMembershipRevoked || cause.code === API_ERROR_CODES.orgRoleChanged)) {
      void queryClient.refetchQueries({ queryKey: QUERY_KEYS.orgMembership });
    }
  };
  // A silent reload keeps open dialogs and the table on screen after a mutation.
  const apiMessage = useApiErrorMessage();
  const refresh = async (silent = false) => { if (!silent) setLoading(true); try { setData((await loadOrgStaff(canManage && !eventId, organization, undefined, eventId)).data); setError(null); } catch (cause) { syncMembershipOnAccessError(cause); setError(isApiError(cause) && cause.status === 403 ? staffErrorMessage(cause.code) : (apiMessage(cause) ?? "Không thể tải dữ liệu nhân sự. Vui lòng thử lại.")); } finally { setLoading(false); } };
  useEffect(() => { void refresh(); }, [eventId]);
  const visibleMembers = useMemo(() => data?.members.filter((member) => !eventId || member.role_code !== "ORG_MANAGER") ?? [], [data, eventId]);
  const run = async (command: StaffCommandInput, success?: string): Promise<boolean> => {
    try {
      await submitStaffCommand(command);
      if (command.type === "leave") {
        await queryClient.refetchQueries({ queryKey: QUERY_KEYS.orgMembership });
        return true;
      }
      setNotice(success ? { tone: "success", text: success } : null);
      await refresh(true);
      return true;
    } catch (cause) {
      syncMembershipOnAccessError(cause);
      setNotice({ tone: "error", text: staffErrorMessage(isApiError(cause) ? cause.code : null, apiMessage(cause)) });
      // Stale rows (removed member, answered or replaced invitation) are reloaded so the table matches the server.
      if (isApiError(cause) && [404, 409, 410].includes(cause.status)) await refresh(true);
      return false;
    }
  };
  if (loading) return <section className="flex flex-col gap-md"><div className="h-10 w-48 animate-pulse bg-neutral" /><div className="h-64 animate-pulse bg-surface" /></section>;
  if (error) return <section className="flex flex-col gap-md"><h1 className="text-headline-lg text-ink">{eventId ? "Nhân sự sự kiện" : "Nhân sự"}</h1><p role="alert" className="border border-danger bg-surface p-lg text-body-md text-danger">{error}</p><Button variant="secondary" size="compact" onClick={() => void refresh()}>Thử lại</Button></section>;
  if (!data) return null;
  return <section className="flex flex-col gap-xl">
    {visibleMembers.length > 0 && <div className="flex flex-col gap-sm md:hidden">{visibleMembers.map((member) => <article key={member.id} className="flex flex-col gap-sm bg-surface p-lg"><div className="flex items-start gap-md"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-neutral text-label-md text-ink">{initials(member)}</span><div className="min-w-0"><h2 className="text-label-lg text-ink">{member.full_name ?? "Chưa cập nhật tên"}</h2><p className="break-all text-body-sm text-ink-muted">{member.email}</p></div></div><dl className="grid grid-cols-[auto,1fr] gap-x-lg gap-y-xs border-t border-border pt-sm text-body-sm"><dt className="text-ink-muted">Vai trò</dt><dd className="text-ink">{ROLE_LABEL[member.role_code]}{member.is_representative && " · Người đại diện"}</dd>{!eventId && <><dt className="text-ink-muted">Sự kiện</dt><dd className="text-ink"><AssignedEvents member={member} onView={() => setViewing(member)} /></dd></>}</dl></article>)}</div>}
    <header className="flex flex-wrap items-start justify-between gap-md"><div><p className="text-label-md text-ink-muted">TỔ CHỨC</p><h1 className="text-headline-lg text-ink">{eventId ? "Nhân sự sự kiện" : "Nhân sự"}</h1><p className="mt-xs text-body-md text-ink-muted">{eventId ? "Nhân viên được phân công cho sự kiện này." : "Quản lý thành viên, vai trò và lời mời trong tổ chức."}</p></div>{!eventId && <div className="flex flex-wrap gap-sm"><Button variant="danger-outline" size="compact" onClick={() => setLeaveOpen(true)}>Rời tổ chức</Button>{canManage && <Button size="compact" onClick={() => { setNotice(null); setInviteOpen(true); }}><MailPlus size={17} aria-hidden />Mời nhân sự</Button>}</div>}</header>
    {notice && <p role={notice.tone === "error" ? "alert" : "status"} className={`flex items-start justify-between gap-md border bg-surface p-md text-body-sm ${notice.tone === "error" ? "border-danger text-danger" : "border-success text-ink"}`}><span>{notice.text}</span><button type="button" className="grid size-6 shrink-0 place-items-center text-ink-muted" aria-label="Đóng thông báo" onClick={() => setNotice(null)}><X size={16} aria-hidden /></button></p>}
    {eventId && <div className="flex items-center gap-sm border border-info bg-surface p-md text-body-sm text-ink"><ShieldCheck size={18} className="text-info" aria-hidden />Danh sách chỉ để xem. Giao vai trò và gán sự kiện trong mục Nhân sự.</div>}
    {visibleMembers.length ? <div className="overflow-x-auto bg-surface"><table className="w-full min-w-[720px] border-collapse text-table-cell"><caption className="sr-only">Danh sách nhân sự</caption><thead><tr>{(eventId ? ["Thành viên", "Vai trò"] : ["Thành viên", "Vai trò", "Sự kiện được gán", "Thao tác"]).map((label) => <th key={label} className="h-tap-min border-b border-border-strong px-md text-left text-label-md text-ink-muted">{label}</th>)}</tr></thead><tbody>{visibleMembers.map((member) => <tr key={member.id} className="border-b border-border hover:bg-neutral"><td className="px-md py-md"><div className="flex items-center gap-md"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-neutral text-label-md text-ink">{initials(member)}</span><span><span className="block text-label-lg text-ink">{member.full_name ?? "Chưa cập nhật tên"}{member.is_representative && <span className="ml-sm text-label-sm text-ink-muted">· Người đại diện</span>}</span><span className="block text-body-sm text-ink-muted">{member.email}</span></span></div></td><td className="px-md py-md"><span className="border border-border-strong px-sm py-xs text-label-sm text-ink">{ROLE_LABEL[member.role_code]}</span></td>{!eventId && <><td className="px-md py-md text-body-sm text-ink"><AssignedEvents member={member} onView={() => setViewing(member)} /></td><td className="px-md py-md">{canManage && !member.is_representative && member.id !== membership.membershipId ? <IconButton icon={MoreHorizontal} label={`Quản lý ${member.full_name ?? member.email}`} onClick={() => setManage(member)} /> : <span className="text-body-sm text-ink-muted">Chỉ xem</span>}</td></>}</tr>)}</tbody></table></div> : <EmptyState message="Chưa có nhân sự" action={canManage && !eventId ? <Button size="compact" onClick={() => { setNotice(null); setInviteOpen(true); }}>Mời nhân sự</Button> : undefined} />}
    {!eventId && canManage && <InvitationPanel data={data} selected={selected} setSelected={setSelected} onAction={run} />}
    {inviteOpen && <InviteDialog error={notice?.tone === "error" ? notice.text : null} value={invite} setValue={setInvite} onClose={() => setInviteOpen(false)} onSubmit={async () => { const email = invite.email.trim(); const ok = await run({ type: "invite", values: invite }, `Đã gửi lời mời tới ${email}. Lời mời có hiệu lực 7 ngày.`); if (ok) { setInvite({ email: "", role_code: "EVENT_MANAGER", event_ids: [] }); setInviteOpen(false); } return ok; }} />}
    {viewing && <AssignedEventsDialog member={viewing} data={data} onClose={() => setViewing(null)} />}
    {manage && <MemberManageDialog member={manage} data={data} eventId={eventId} assignmentOnly={membership.role !== "ORG_MANAGER"} onClose={() => setManage(null)} onSave={async (role, eventIds) => { const name = manage.full_name ?? manage.email; if (role !== manage.role_code && !(await run({ type: "role", id: manage.id, role }, `Đã đổi vai trò của ${name}.`))) return; if (IS_STAFF_ASSIGNMENT_AVAILABLE && role !== "ORG_MANAGER") { const targets = eventId ? [eventId] : data.events.map((event) => event.id); for (const id of targets) { const assigned = eventIds.includes(id); if (assigned !== manage.event_ids.includes(id) && !(await run({ type: "assign", id: manage.id, eventId: id, assigned }, assigned ? `Đã gán ${name} vào sự kiện.` : `Đã bỏ gán ${name} khỏi sự kiện.`))) { setManage(null); return; } } } setManage(null); }} onRemove={() => { setManage(null); setConfirm(manage); }} />}
    {confirm && <ConfirmDestructiveDialog isOpen onOpenChange={(open) => { if (!open) setConfirm(null); }} title={`Gỡ ${confirm.full_name ?? confirm.email} khỏi tổ chức?`} confirmLabel="Gỡ nhân sự" pendingLabel="Đang gỡ..." keepLabel="Giữ lại" onConfirm={() => { setConfirm(null); void run({ type: "remove", id: confirm.id }, `Đã gỡ ${confirm.full_name ?? confirm.email} khỏi tổ chức.`); }}><p className="text-body-md text-ink-muted">Thành viên sẽ mất quyền truy cập vào không gian tổ chức và các sự kiện được giao.</p></ConfirmDestructiveDialog>}
    {leaveOpen && <ConfirmDestructiveDialog isOpen onOpenChange={(open) => { if (!open) setLeaveOpen(false); }} title="Rời tổ chức?" confirmLabel="Rời tổ chức" pendingLabel="Đang rời..." keepLabel="Ở lại" onConfirm={() => { setLeaveOpen(false); void run({ type: "leave" }); }}><p className="text-body-md text-ink-muted">Bạn sẽ mất quyền truy cập vào tổ chức và các sự kiện được giao. Người đại diện phải chuyển tư cách trước khi rời tổ chức.</p></ConfirmDestructiveDialog>}
  </section>;
}

/** Events a member is assigned to: an eye button that opens the list, instead of cramming names into the cell. */
function AssignedEvents({ member, onView }: { member: OrgStaffMember; onView: () => void }) {
  if (member.role_code === "ORG_MANAGER") return <span className="text-ink-muted">Tất cả sự kiện</span>;
  if (!member.event_ids.length) return <span className="text-ink-muted">Chưa được gán</span>;
  return <span className="inline-flex items-center gap-sm"><IconButton icon={Eye} label={`Xem sự kiện được gán cho ${member.full_name ?? member.email}`} onClick={onView} /><span className="text-body-sm text-ink-muted">{member.event_ids.length} sự kiện</span></span>;
}

function AssignedEventsDialog({ member, data, onClose }: { member: OrgStaffMember; data: OrgStaffData; onClose: () => void }) {
  const stateText = useTranslations("EventProfile.state");
  const sessionsText = useTranslations("EventProfile");
  const { describeDate, formatTime } = useOrgFormatters();
  const events = member.event_ids.map((id) => ({ id, event: data.events.find((item) => item.id === id) }));
  return <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-md" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div role="dialog" aria-modal="true" aria-labelledby="assigned-events-title" className="max-h-[90vh] w-full max-w-reading-max overflow-y-auto bg-surface p-xl shadow-overlay"><div className="flex items-start justify-between gap-md"><div><h2 id="assigned-events-title" className="text-headline-md text-ink">Sự kiện được gán</h2><p className="mt-xs text-body-sm text-ink-muted">{member.full_name ?? member.email} · {member.event_ids.length} sự kiện</p></div><button type="button" className="grid size-tap-min place-items-center text-ink-muted" onClick={onClose} aria-label="Đóng"><X size={20} /></button></div><ul className="mt-lg flex flex-col gap-sm">{events.map(({ id, event }) => {
    if (!event) return <li key={id} className="border border-border p-md text-body-sm text-ink-muted">Không đọc được thông tin sự kiện</li>;
    const state = toOrgEventState(event.status, event.is_sale_paused);
    const active = event.sessions.filter((session) => session.status !== "CANCELLED");
    const next = active.map((session) => session.starts_at).sort()[0];
    return <li key={id}><Link href={orgEventPath(id)} onClick={onClose} className="group flex items-start justify-between gap-md border border-border p-md transition-colors duration-120 hover:bg-neutral"><span className="flex min-w-0 flex-col gap-xs"><span className="text-label-lg text-ink break-words group-hover:underline">{event.name.vi}</span><span className="text-body-sm text-ink-muted">{event.venue.name.vi} · {event.venue.city.name.vi}</span><span className="text-body-sm text-ink-muted">{next ? `${describeDate(next).shortDate} · ${formatTime(next)} · ` : ""}{sessionsText("sessionCount", { count: active.length })}</span></span><span className="flex shrink-0 items-center gap-sm"><StatusTag tone={EVENT_STATE_TONE[state]}>{stateText(state)}</StatusTag><ChevronRight size={18} className="text-ink-muted" aria-hidden /></span></Link></li>;
  })}</ul></div></div>;
}

function InvitationPanel({ data, selected, setSelected, onAction }: { data: OrgStaffData; selected: string[]; setSelected: (value: string[]) => void; onAction: (command: StaffCommandInput, success?: string) => Promise<boolean> }) {
  // Expired invitations stay listed so they can be resent or revoked.
  const pending = data.invitations.filter((item) => item.status === "PENDING" || item.status === "EXPIRED");
  const [busy, setBusy] = useState(false);
  const act = async (command: StaffCommandInput, success: string) => { setBusy(true); const ok = await onAction(command, success); setBusy(false); return ok; };
  // The selection is cleared either way: a failed batch reloads the list, which may drop rows.
  const revokeSelected = async () => { const ids = selected.filter((id) => pending.some((item) => item.id === id)); await act({ type: "revoke", ids }, `Đã thu hồi ${ids.length} lời mời.`); setSelected([]); };
  return <section className="flex flex-col gap-md"><div className="flex items-center justify-between"><h2 className="text-headline-md text-ink">Lời mời đang chờ</h2>{selected.length > 0 && <Button variant="secondary" size="compact" disabled={busy} onClick={() => void revokeSelected()}>{busy ? "Đang thu hồi..." : `Thu hồi ${selected.length} lời mời`}</Button>}</div>{pending.length ? <div className="overflow-x-auto bg-surface"><table className="w-full min-w-[640px] border-collapse text-table-cell"><thead><tr><th className="w-12 border-b border-border-strong px-md" /><th className="border-b border-border-strong px-md py-sm text-left text-label-md text-ink-muted">Email</th><th className="border-b border-border-strong px-md py-sm text-left text-label-md text-ink-muted">Vai trò</th><th className="border-b border-border-strong px-md py-sm text-left text-label-md text-ink-muted">Hạn</th><th className="border-b border-border-strong px-md py-sm text-left text-label-md text-ink-muted">Trạng thái</th></tr></thead><tbody>{pending.map((item) => { const expired = item.status === "EXPIRED" || Date.parse(item.expires_at) <= Date.now(); return <tr key={item.id} className="border-b border-border"><td className="px-md py-sm"><input type="checkbox" aria-label={`Chọn lời mời ${item.email}`} checked={selected.includes(item.id)} onChange={(event) => setSelected(event.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))} /></td><td className="px-md py-sm text-ink">{item.email}</td><td className="px-md py-sm text-body-sm text-ink-muted">{ROLE_LABEL[item.role_code]}</td><td className="px-md py-sm text-body-sm text-ink-muted">{expired ? "Đã hết hạn" : `Còn ${Math.max(1, Math.ceil((Date.parse(item.expires_at) - Date.now()) / 86_400_000))} ngày`}</td><td className="px-md py-sm">{expired ? <IconButton icon={RotateCw} label={`Gửi lại lời mời tới ${item.email}`} disabled={busy} onClick={() => void act({ type: "resend", id: item.id }, `Đã gửi lại lời mời tới ${item.email}.`)} /> : <span className="text-body-sm text-ink-muted">Đang chờ</span>}</td></tr>; })}</tbody></table></div> : <p className="bg-surface p-lg text-body-md text-ink-muted">Không có lời mời đang chờ.</p>}</section>;
}

function MemberManageDialog({ member, data, eventId, assignmentOnly = false, onClose, onSave, onRemove }: { member: OrgStaffMember; data: OrgStaffData; eventId?: string; assignmentOnly?: boolean; onClose: () => void; onSave: (role: OrgRoleCode, eventIds: string[]) => Promise<void>; onRemove: () => void }) {
  const [role, setRole] = useState(member.role_code);
  const [eventIds, setEventIds] = useState(member.event_ids);
  const [pending, setPending] = useState(false);
  const save = async () => { setPending(true); await onSave(role, eventIds); setPending(false); };
  return <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-md" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}><div role="dialog" aria-modal="true" aria-labelledby="manage-staff-title" className="max-h-[90vh] w-full max-w-reading-max overflow-y-auto bg-surface p-xl shadow-overlay"><div className="flex items-start justify-between gap-md"><div><h2 id="manage-staff-title" className="text-headline-md text-ink">{assignmentOnly ? "Gán nhân sự vào sự kiện" : `Quản lý ${member.full_name ?? member.email}`}</h2><p className="mt-xs text-body-sm text-ink-muted">{assignmentOnly ? "Chỉ nhân viên soát vé có thể được gán bởi quản lý sự kiện." : "Thay đổi quyền có hiệu lực sau khi lưu."}</p></div><button type="button" className="grid size-tap-min place-items-center text-ink-muted" onClick={onClose} aria-label="Đóng"><X size={20} /></button></div><div className="mt-xl flex flex-col gap-lg">{!assignmentOnly && <label className="flex flex-col gap-xs text-label-md text-ink">Vai trò<select value={role} onChange={(event) => setRole(event.target.value as OrgRoleCode)} className="h-11 border border-border-strong px-md text-body-md">{ROLE_OPTIONS.map((option) => <option key={option} value={option}>{ROLE_LABEL[option]}</option>)}</select></label>}{IS_STAFF_ASSIGNMENT_AVAILABLE && role !== "ORG_MANAGER" && <fieldset className="flex flex-col gap-xs"><legend className="text-label-md text-ink">Sự kiện được gán</legend>{(eventId ? [data.events.find((event) => event.id === eventId) ?? { id: eventId, name: { vi: "Sự kiện này" } }] : data.events).length ? (eventId ? [data.events.find((event) => event.id === eventId) ?? { id: eventId, name: { vi: "Sự kiện này" } }] : data.events).map((event) => <label key={event.id} className="flex min-h-tap-min items-center gap-sm text-body-md text-ink"><input type="checkbox" checked={eventIds.includes(event.id)} onChange={(change) => setEventIds(change.target.checked ? [...eventIds, event.id] : eventIds.filter((id) => id !== event.id))} />{event.name.vi}{event.id === eventId && <span className="text-body-sm text-ink-muted">(đang xem)</span>}</label>) : <p className="text-body-sm text-ink-muted">Chưa có sự kiện nào để gán.</p>}</fieldset>}<div className="flex flex-wrap justify-between gap-sm border-t border-border pt-lg">{!assignmentOnly && <Button variant="danger" size="compact" disabled={pending} onClick={onRemove}>Gỡ nhân sự</Button>}<div className="flex gap-sm"><Button variant="secondary" size="compact" disabled={pending} onClick={onClose}>Hủy</Button><Button size="compact" disabled={pending} onClick={() => void save()}>{pending ? "Đang lưu..." : "Lưu thay đổi"}</Button></div></div></div></div></div>;
}

function InviteDialog({ error, value, setValue, onClose, onSubmit }: { error: string | null; value: InviteStaffValues; setValue: (value: InviteStaffValues) => void; onClose: () => void; onSubmit: () => Promise<boolean> }) {
  const [pending, setPending] = useState(false);
  const submit = async () => { if (pending) return; setPending(true); await onSubmit(); setPending(false); };
  return <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-md" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div role="dialog" aria-modal="true" aria-labelledby="invite-staff-title" className="max-h-[90vh] w-full max-w-reading-max overflow-y-auto bg-surface p-xl shadow-overlay"><div className="flex items-start justify-between gap-md"><div><h2 id="invite-staff-title" className="text-headline-md text-ink">Mời nhân sự</h2><p className="mt-xs text-body-sm text-ink-muted">Lời mời có hiệu lực trong 7 ngày.</p></div><button type="button" className="grid size-tap-min place-items-center text-ink-muted" onClick={onClose} aria-label="Đóng"><X size={20} /></button></div><form className="mt-xl flex flex-col gap-lg" onSubmit={(event) => { event.preventDefault(); void submit(); }}><label className="flex flex-col gap-xs text-label-md text-ink">Email<input required type="email" value={value.email} onChange={(event) => setValue({ ...value, email: event.target.value })} className="h-11 border border-border-strong px-md text-body-md" placeholder="email@example.com" /></label><label className="flex flex-col gap-xs text-label-md text-ink">Vai trò<select value={value.role_code} onChange={(event) => setValue({ ...value, role_code: event.target.value as OrgRoleCode })} className="h-11 border border-border-strong px-md text-body-md">{ROLE_OPTIONS.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}</select></label>{error && <p role="alert" className="border border-danger p-md text-body-sm text-danger">{error}</p>}<div className="mt-md flex justify-end gap-sm"><Button variant="secondary" size="compact" disabled={pending} onClick={onClose}>Hủy</Button><Button size="compact" type="submit" disabled={pending}>{pending ? "Đang gửi..." : "Gửi lời mời"}</Button></div></form></div></div>;
}
