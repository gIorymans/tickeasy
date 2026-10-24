"use client";

import { IS_MOCK_API } from "@/config/api";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { useOrgProfile } from "@/hooks/use-org-profile";
import { profileErrorMessage } from "@/lib/organization/profile";
import { SkeletonBlock } from "../ui/skeleton-block";
import { DisplayForm } from "./display-form";
import { LegalSection } from "./legal-section";
import { RepresentativeSection } from "./representative-section";
import { ClosureSection } from "./closure-section";

/** Organization profile follows the workspace shell and its capability gate. */
export function OrgProfileScreen() {
  const { query, save, refresh } = useOrgProfile();
  const data = query.data;
  return <Container className="flex min-w-0 flex-col gap-2xl py-2xl">
    <header className="flex flex-col gap-sm"><h1 className="text-headline-lg">Hồ sơ tổ chức</h1><p className="max-w-reading-max text-body-md text-ink-muted">Quản lý thông tin hiển thị, hồ sơ pháp lý và trách nhiệm của Người đại diện.</p></header>
    {IS_MOCK_API && <p className="text-body-sm text-ink-subtle">Dữ liệu và thao tác đang được mô phỏng trong trình duyệt. Chưa gửi hồ sơ, email hoặc yêu cầu tới hệ thống thật.</p>}
    {query.isPending && <div role="status" aria-label="Đang tải hồ sơ tổ chức" className="flex flex-col gap-lg bg-surface p-xl"><SkeletonBlock className="h-xl w-1/2" /><SkeletonBlock className="h-3xl" /><SkeletonBlock className="h-4xl" /></div>}
    {query.isError && <div className="flex flex-col items-start gap-md bg-danger-surface p-lg"><p role="alert" className="text-body-sm">{profileErrorMessage(query.error)}</p><Button variant="secondary" size="compact" onClick={() => void query.refetch()}>Thử lại</Button></div>}
    {query.isSuccess && !data && <section className="flex flex-col items-start gap-md bg-surface p-xl"><p className="text-body-md">Chưa có dữ liệu hồ sơ tổ chức. Liên hệ Người đại diện nếu hồ sơ chưa được đồng bộ.</p><Button variant="secondary" size="compact" onClick={() => void query.refetch()}>Tải lại hồ sơ</Button></section>}
    {data && <><DisplayForm initial={data.display} onSave={(values) => save.mutateAsync(values)} /><LegalSection data={data} refresh={refresh} /><RepresentativeSection data={data} refresh={refresh} /><ClosureSection data={data} refresh={refresh} /></>}
  </Container>;
}
