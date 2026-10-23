import { SeatTemplateListScreen } from "@/components/organization/seat-maps/seat-template-list-screen";
import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";

export const generateMetadata = buildOrgPageMetadata("seatMaps");

export const instant = false;

/** Organization templates with per-template edit and preview access. */
export default function Page() { return <SeatTemplateListScreen />; }
