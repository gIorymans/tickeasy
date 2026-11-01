# Identity Service

Identity owns accounts, organizations, organization memberships, roles and event staff assignments.
Requires Java 21, Maven, PostgreSQL and Redis. See [infrastructure](../../infra/README.md)
for environment setup and deployment. The backend Identity maintainers own this module.

## Internal Catalog authorization

`tickeasy.identity.v1.OrganizationEventAccess` is defined in
[`organization_event_access.proto`](../../libs/tickeasy-common/common-grpc/src/main/proto/identity/organization_event_access.proto).
The common-grpc Maven module generates the messages and `OrganizationEventAccessGrpc` stub.

Spring gRPC listens on `spring.grpc.server.port`, configurable with `IDENTITY_GRPC_PORT` (default 9091).
This port is for trusted backend services only; it must remain on the private service network.
The gateway must not route these RPCs. Caller authentication/network trust is an infrastructure
boundary: the supplied account ID must come from the authenticated REST context in Catalog,
never from an arbitrary client request body. No public HTTP endpoint is added here.

`ResolveAccess` accepts canonical UUID `organization_id` and `account_id` strings and returns
`role` and `assigned_event_ids`. Account, organization and membership must all be ACTIVE.
Supported roles are `ORG_MANAGER`, `EVENT_MANAGER` and `CHECKIN_STAFF`. An organization manager
receives an empty assignment list and has organization-wide scope. Other roles receive their
assigned UUID event IDs; Catalog still enforces the role and operation-specific permissions.
The role and assignments are read in a consistent transaction without a permission cache.

`RegisterCreatedEvent` additionally accepts a canonical UUID `event_id`. Catalog invokes this
during its event creation flow and owns validation that the event belongs to the organization.
Only active organization managers and event managers may register. A single SQL statement
checks permission and inserts/upserts the creator assignment; concurrent/repeated calls preserve
the original `assigned_at` and `assigned_by`. Identity does not read or write Catalog data.
There is no distributed transaction between Catalog creation and the Identity assignment;
Catalog must handle failure/retry in its creation workflow.

Example protobuf JSON fields for registration:

```json
{
  "organizationId": "11111111-1111-4111-8111-111111111111",
  "accountId": "22222222-2222-4222-8222-222222222222",
  "eventId": "33333333-3333-4333-8333-333333333333"
}
```

RPC failures use `INVALID_ARGUMENT` for malformed IDs, `PERMISSION_DENIED` for missing or
inactive access and disallowed roles, and `INTERNAL` for unexpected failures. Internal details
are logged server-side. Shared business-error metadata uses the ASCII key `error-code`.

No schema migration is needed: existing UUID keys and the assignment composite primary key
support these operations. Database changes must continue through versioned migrations.

## Build

From the repository root, run `mvn -pl services/identity -am compile -DskipTests` with Java 21.
The compile lifecycle runs Checkstyle and generates protobuf/gRPC sources. Run locally using
the project's existing Spring Boot workflow with the PostgreSQL and Redis environment configured.
Verification and deployment follow the repository's separately authorized phases.
