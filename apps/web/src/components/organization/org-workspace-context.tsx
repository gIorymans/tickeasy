"use client";

import { createContext, useContext, type ReactNode } from "react";
import {
  hasOrgCapability,
  isOrganizationSuspended,
  type OrgCapability,
} from "@/lib/organization/permissions";
import type { OrgMembership } from "@/types/organization";

interface OrgWorkspaceValue {
  membership: OrgMembership;
  can: (capability: OrgCapability) => boolean;
  isSuspended: boolean;
}

const OrgWorkspaceContext = createContext<OrgWorkspaceValue | null>(null);

/** Shares the loaded membership with every screen of the workspace. */
export function OrgWorkspaceProvider({
  membership,
  children,
}: {
  membership: OrgMembership;
  children: ReactNode;
}) {
  const value: OrgWorkspaceValue = {
    membership,
    can: (capability) => hasOrgCapability(membership, capability),
    isSuspended: isOrganizationSuspended(membership),
  };
  return <OrgWorkspaceContext.Provider value={value}>{children}</OrgWorkspaceContext.Provider>;
}

/**
 * Membership and permission checks of the current member.
 * @throws Error when used outside the workspace shell, which is a programming error
 */
export function useOrgWorkspace(): OrgWorkspaceValue {
  const value = useContext(OrgWorkspaceContext);
  if (!value) throw new Error("useOrgWorkspace must be used inside OrgWorkspaceProvider");
  return value;
}
