# Catalog Service

Owns event data in MongoDB and the public search index in Elasticsearch.
Owner: Nguyen. See [data design](../../docs/07-databases/catalog-service.md),
[sprint plan](../../docs/09-apis/sprints.md) and [infrastructure](../../infra/README.md).

## Run locally

Requires Java 21, Maven 3.9+, MongoDB, Elasticsearch and Identity gRPC.
Copy root `.env.example` to `.env` and configure connection credentials.
Run from the repository root:

```powershell
mvn -pl services/catalog -am -DskipTests install
java -jar services/catalog/target/catalog-service-0.0.1-SNAPSHOT.jar
```

HTTP port: **8082**. Clients call through Gateway.
`IDENTITY_GRPC_TARGET` defaults to `localhost:9091`; deadline defaults to 3000 ms.
Deployment uses the service `Dockerfile`. Automated tests belong to the separate
[sprint testing phase](../../docs/09-apis/sprints.md); the command above skips them.

## APIs and data

[OpenAPI](src/main/resources/openapi/organization-events.json) ·
[Manual requests, accounts and fixture IDs](../../docs/09-apis/requests/catalog/README.md)

Event IDs, event references, organization IDs and event creators use UUIDs;
other Catalog primary IDs remain ObjectIds. Event CRUD and seat-map duplication
check current access through Identity gRPC. Seat-map APIs require ORG_MANAGER, except
duplication which also admits an assigned EVENT_MANAGER.

Categories, seat maps, events, banner, sessions, the event seat-map choice and ticket-type
list/create (manual requests **01–20**) follow the shared standard: `ApiResponse`, Bean
Validation on request DTOs (every constraint message is an `ErrorCode` name) and
`PageResponse` (`?page=0&size=20`). In patch bodies an absent or `null` field keeps its stored
value. The other organization and public event APIs, including ticket-type patch/delete and
price tiers, return the legacy `data` / `error` envelopes until they are refactored.

Only never-approved drafts can be soft deleted. Important edits to approved events
require review. POST retries create new records; there is no idempotency-key contract.
Creation may leave an unused Identity assignment if Mongo insertion fails.
Duplication uses compensation, not a transaction or concurrent source snapshot;
a crash can leave unattached seats.

## Session configuration and banner uploads

The six configuration endpoints are included in the linked OpenAPI and manual request
files **13–18**. Session IDs are ObjectIds; event IDs remain UUIDs. Session creation
requires `startsAt`, `endsAt`, `checkinOpensAt`, `checkinClosesAt` as ISO-8601 instants.
Ends must follow starts for both windows; overlapping sessions are permitted.
The wizard may create sessions before choosing a template (`seatMapId` is null).
`PUT .../seat-map` accepts `{"seatMapId":"<ObjectId>"}`, freezes the organization-owned
template and copies maps and seats independently for all current and future sessions.
Repeating the same selection preserves snapshot IDs. Replaced snapshots and soft-deleted
sessions remain available for audit. These writes use Mongo transactions and the parent
event revision; conflicting writers receive `409 CATALOG_EVENT_CONCURRENT_UPDATE`.
Only never-approved `DRAFT`/`REJECTED` events can change configuration directly;
approved schedule changes and cancellation/refund use the separate approval flow.

**Runtime requirement:** MongoDB must run as replica set `rs0`, including local/dev.
See [infrastructure instructions](../../infra/README.md) before starting Catalog.
The connection sets `replicaSet=${MONGO_REPLICA_SET:rs0}&directConnection=true` for
single-node dev. Use an appropriate multi-host replica set URI for production.
Apply [V004](src/main/resources/db/migration/V004__session_configuration.js) after
V003 with writers stopped; it adds session audit fields and indexes without inferring
legacy template associations. Migrations are manual; application startup does not run them.

Banner PUT accepts multipart part `file`, PNG/JPEG, at most **5 MiB / 40 megapixels**; each
rejection reason has its own `CATALOG_BANNER_*` code, and a file over the multipart limit is
refused earlier with `ERR_UPLOAD_TOO_LARGE`.
Configure `MINIO_ENABLED=true`, the Catalog bucket and `CATALOG_ASSET_BASE_URL` pointing
to a durable public bucket or asset proxy (default: MinIO endpoint plus Catalog bucket).
The operator must create the bucket and permit asset reads via bucket policy or proxy;
the application does not grant public access. No temporary presigned URL is persisted.
Banner updates are immediate on `DRAFT`, `REJECTED`, `APPROVED`, `PUBLISHED` events.
Prior banners and unused uploads after ambiguous Mongo outcomes are retained; configure
an asset lifecycle/cleanup policy. Object storage and MongoDB are not one transaction.

To prepare isolated manual data, install `mongosh`, set `CATALOG_MONGO_URI` to the
authenticated **catalog** replica set URI, and set `TICK_EASY_FIXTURE_ORG_ID` and
`TICK_EASY_FIXTURE_ACTOR_ID` to an existing Identity organization and its ORG_MANAGER:

```powershell
mongosh "$env:CATALOG_MONGO_URI" --file services/catalog/src/main/resources/db/fixtures/event-configuration.js
```

Run from the repository root. The fixture uses dedicated event **31**, template **41**
and session **42** (full IDs in request files). It is not applied automatically and
does not create Identity accounts or staff assignments. Session DELETE consumes the
fixture; use POST session and copy the returned ID to repeat manual deletion.

## Pricing and policy configuration

Nine endpoints (group discounts, sales policy, refund policy, fee preview) are in
[OpenAPI](src/main/resources/openapi/organization-event-policies.json) and manual request
files **26–34**. All data is embedded in the event document and written under the event
revision guard (`409 CATALOG_EVENT_CONCURRENT_UPDATE` on conflict); no migration is needed.

- Group discounts live in `ticketClasses[].groupDiscounts`, at most one per ticket type.
  `PERCENTAGE` uses `discountRateBp`; `FIXED_AMOUNT` uses `discountAmount`, deducted once per
  order. Changing a ticket type price or `maxPerOrder` is rejected if it breaks its discount.
- Group discounts and the refund policy change only on never-approved `DRAFT`/`REJECTED`
  events. The sales policy (`maxTicketsPerAccount` null or 2–4) also changes on `APPROVED`
  and `PUBLISHED` events.
- Refund policy and fee preview read `FINANCE_DEFAULTS` from `platform_configs`; PUT refund
  policy and fee preview return `503 CATALOG_FINANCE_CONFIG_UNAVAILABLE` if it lacks the
  needed values (see finance seed below). Fee preview is ORG_MANAGER only.

## Public event discovery

`GET /api/v1/events`, `GET /api/v1/events/suggestions` and `GET /api/v1/events/{slug}` need no
login (the Gateway opens exactly these GET paths). See
[OpenAPI](src/main/resources/openapi/public-events.json) and manual request files **35–37**.

- **List and suggestions** read the Elasticsearch index only. Pagination is zero-based
  (`size` 1–50, `(page+1)*size <= 10000`). The keyword matches event and venue names
  ignoring case and diacritics; suggestions match the last typed word as a prefix. Search
  failures answer `503 CATALOG_EVENT_SEARCH_UNAVAILABLE`.
- **List** responses are cached in Redis for 30 seconds per normalized query. **Detail** reads
  MongoDB, is cached per slug for 5 minutes (+-10%), and unknown or non-public slugs are cached
  for 30 seconds. Detail is public for PUBLISHED, COMPLETED and CANCELLED events that are not
  deleted; any other state answers `404`. Lists only contain PUBLISHED events.
- **Redis is optional**: errors are logged, trip a 5-second breaker and the APIs read the source.
  Concurrent misses inside one instance share one load. Metric `catalog.read.cache` (tags
  `cache`, `result`) shows hit, miss, negative_hit, coalesced, load, bypass and error.
  `management.health.redis` is disabled on purpose.
- **Invalidation:** every write that bumps an event revision calls
  `PublicEventCache.evictDetail(slug)` (after commit inside transactions). New flows that change
  what buyers see (approve/publish, sales pause, cancellation, change requests) must call it too.
  A reader that loaded old data just before a write can re-cache it until the TTL expires.

**Index v2:** the projection now carries list fields (category, city and venue names, next
session) and an ASCII-folding analyzer, so the default index is `catalog-events-v2`. Set
`CATALOG_SEARCH_INDEX_NAME=catalog-events-v2` in existing `.env` files; the synchronizer creates
and fills it on its first pass. `catalog-events-v1` is no longer used and can be deleted.
Apply [V006](src/main/resources/db/migration/V006__public_event_read_indexes.js) (slug and
synchronization indexes; Spring does not create `@Indexed` indexes) after V004. Fixture for manual
requests: [public-events.js](src/main/resources/db/fixtures/public-events.js).
Description HTML is returned as authored; clients must sanitize it before rendering.

## Admin categories and featured events

Eight PLATFORM_ADMIN APIs under `/api/v1/admin/categories` and `/api/v1/admin/featured-events`.
See [OpenAPI](src/main/resources/openapi/admin-catalog-content.json) and manual request files
**39–46**. Apply [V007](src/main/resources/db/migration/V007__admin_catalog_content.js) first
(unique `categories.slug`, `featured_events` indexes, backfill from `events.isFeatured`).
Fixture: [admin-catalog-content.js](src/main/resources/db/fixtures/admin-catalog-content.js).

- Lists are not paginated. The order APIs take every ID exactly once and renumber `displayOrder`
  1..n in one MongoDB transaction; write conflicts answer `409 *_CONCURRENT_UPDATE`.
- A missing category slug is generated from `name.vi`. Deactivating a category does not hide its
  events. Category writes evict the public detail cache of its events after commit.
- Only PUBLISHED events can be pinned, without limit. `featured_events` holds order and audit;
  `events.isFeatured` mirrors it in the same transaction without bumping the event revision, and
  the public search sees it after the next synchronization. The public home order does not use
  `displayOrder` yet.
- Organization names come from Identity `OrganizationDirectory.GetOrganizationSummaries` (one
  batched call); if Identity fails the list still answers with `organization.name = null`.
  Sold-out state is not returned because Booking has no inventory data yet.

## Search and finance seed

Only PUBLISHED events enter the search index. Synchronization is eventual:
initial delay 10 seconds, then 30 seconds between passes. Configure with
`CATALOG_SEARCH_*`; disable with `CATALOG_SEARCH_ENABLED=false`.

Finance seed is disabled by default. To enable it, set
`CATALOG_FINANCE_SEED_ENABLED=true`, both `CATALOG_GATEWAY_*_FEE_RATE_BP` values
and `CATALOG_FINANCE_SEED_ADMIN_ID` (existing admin ObjectId).
Rates must be 0–10000 basis points; default platform fee is 500 bp.
[V001](src/main/resources/db/migration/V001__finance_defaults.json) inserts missing
defaults only; use a new migration to change existing data.

## Legacy migrations

[V002](src/main/resources/db/migration/V002__event_organization_uuid.js) converts
organization IDs; [V003](src/main/resources/db/migration/V003__event_ids_and_creators_uuid.js)
converts event IDs, references and creators. Run V002 before V003.

Both default to dry-run and require verified ID mappings. Before `APPLY=true`,
back up Catalog and stop its writers/search worker. V003 archives original events
in `events_v003_archive`; retain it for recovery. Reconcile Elasticsearch and
coordinate external event-ID references before reopening reads.
