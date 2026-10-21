import { SeatTemplateBuilder } from "@/components/organization/event-creator/seat-template-builder";
import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";

export const generateMetadata = buildOrgPageMetadata("seatMaps");
export const instant = false;

/** Template creation entry used by event creation step three. */
export default function Page() { return <SeatTemplateBuilder />; }
