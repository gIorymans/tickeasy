import type { NextRequest } from "next/server";
import { forwardToIdentityGateway } from "@/lib/identity/bff-server";

interface RouteContext {
  params: Promise<{
    path: string[];
  }>;
}

async function handle(request: NextRequest, { params }: RouteContext): Promise<Response> {
  const { path } = await params;
  return forwardToIdentityGateway(request, path);
}

export {
  handle as GET,
  handle as POST,
  handle as PUT,
  handle as PATCH,
  handle as DELETE,
};
