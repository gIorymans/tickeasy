import { SeatTemplateEditorScreen } from "@/components/organization/seat-maps/seat-template-editor-screen";
import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";

export const generateMetadata = buildOrgPageMetadata("seatMaps");
export const instant = false;

/** Locked templates open read-only; editable templates use the shared desktop builder. */
export default async function Page({ params }: { params: Promise<{ templateId: string }> }) {
  const { templateId } = await params;
  return <SeatTemplateEditorScreen templateId={templateId} />;
}
