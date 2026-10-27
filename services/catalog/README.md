# Catalog Service

Catalog owns MongoDB event data and the Elasticsearch public search projection. See
[the sprint plan](../../docs/09-apis/sprints.md) and
[the data design](../../docs/07-databases/catalog-service.md).

## Local setup

Use Java 21 and Maven 3.9+. Copy the root `.env.example` to `.env` and supply the
MongoDB and Elasticsearch credentials. Run commands from the repository root:

```powershell
mvn -pl services/catalog -am -DskipTests package
java -jar services/catalog/target/catalog-service-0.0.1-SNAPSHOT.jar
```

The service listens on port 8082. Infrastructure setup is documented in
[infra/README.md](../../infra/README.md); the service does not provision it.
Deployment uses the existing `Dockerfile`. Ownership: Nguyen, Catalog, Sprint 1.
Automated integration/load verification belongs to the separate sprint testing phase.

## Search synchronization

The existing Elasticsearch starter and connection properties are reused. The
`EventSearchSynchronizer` creates `catalog-events-v1` with explicit field mappings
and reconciles MongoDB into that index after a 10-second initial delay, then with
a 30-second delay between completed passes. These values and the batch size
(default 200, maximum 1000) are configurable through `CATALOG_SEARCH_*` variables.
Set `CATALOG_SEARCH_ENABLED=false` to disable the worker.

Only `PUBLISHED` events are indexed. Draft and review data stay in MongoDB. The
projection includes bilingual names, category, city, prices, banner, sale pause,
featured flag and non-cancelled session dates. Public APIs should query this
projection, and use MongoDB as the authority for current event status and detail.

The worker scans source documents in `_id` batches, loads sessions by batch and
upserts by event ID. It also scrolls the index to remove entries missing from the
published source. Updates to sessions are therefore included even when the parent
event's `updatedAt` is unchanged. A failed pass logs its stack trace and retries on
the next schedule; restart backfills data without a saved in-memory checkpoint.
The approach works with standalone MongoDB and does not require change streams.

Synchronization is eventual: normally one scheduling interval plus scan/refresh
time, and longer during outages. This is a full reconciliation baseline; its
throughput has not been load-tested. Search consumers must recheck MongoDB for
actions requiring current availability. Redis caching and REST APIs are implemented
in their assigned API tasks.

## Initial finance configuration

`db/migration/V001__finance_defaults.json` supplies the versioned initial values:
refund ceiling 8000 bp, settlement at D+3, payout deadline D+15, VND and version v1.
The agreed platform default is 500 bp (5%). Existing documents are never overwritten;
the initializer uses insert-only upsert and a unique configuration-key index.

To create `FINANCE_DEFAULTS` on startup, configure:

```dotenv
CATALOG_FINANCE_SEED_ENABLED=true
CATALOG_DEFAULT_FEE_RATE_BP=500
CATALOG_GATEWAY_PAYMENT_FEE_RATE_BP=<agreed-payment-rate-in-basis-points>
CATALOG_GATEWAY_REFUND_FEE_RATE_BP=<agreed-refund-rate-in-basis-points>
CATALOG_FINANCE_SEED_ADMIN_ID=<existing-admin-object-id>
```

All rates must be integers between 0 and 10000. The admin ID must be a valid
ObjectId; the operator must select an existing admin. Seed is disabled by default
until the MoMo rates and admin identity have been supplied. Missing/invalid values
fail startup when a new seed is requested. MoMo configuration rates do not replace
actual gateway fee amounts recorded for payments and refunds under the business rules.

Do not edit the V001 seed to migrate an existing installation. Add a new versioned
migration for subsequent changes. This runner only applies the initial finance seed;
it is not a general MongoDB migration engine.
