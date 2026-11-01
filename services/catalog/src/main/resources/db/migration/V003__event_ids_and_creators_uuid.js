// Offline mongosh migration: stop all Catalog writes and search synchronization; back up Catalog first.
// EVENT_ID_MAPPING maps legacy event ObjectId hex to explicitly reviewed Identity event UUIDs.
// ACCOUNT_ID_MAPPING maps legacy createdBy ObjectId hex to verified Identity account UUIDs.
// Dry run is the default. APPLY=true permits writes; never run against a shared environment implicitly.
// Example: EVENT_ID_MAPPING='{"<old-event-id>":"<uuid>"}' ACCOUNT_ID_MAPPING='{}' mongosh <uri> --file <file>
// Event _id is immutable: archive the old document, remove that archived source, insert its UUID
// replacement, then rewrite references. The order preserves the unique slug index. If interrupted,
// rerun with the same mappings: archived sources are replayed. Keep services stopped throughout.
if (db.getName() !== "catalog") throw new Error("Select the catalog database explicitly");
const apply = process.env.APPLY === "true";
const eventMapping = JSON.parse(process.env.EVENT_ID_MAPPING || "{}");
const accountMapping = JSON.parse(process.env.ACCOUNT_ID_MAPPING || "{}");
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
for (const mapping of [eventMapping, accountMapping]) {
  for (const [oldId, uuid] of Object.entries(mapping)) {
    if (!/^[0-9a-f]{24}$/i.test(oldId) || !uuidPattern.test(uuid)) throw new Error("Invalid ID mapping");
  }
}
if (new Set(Object.values(eventMapping).map(value => value.toLowerCase())).size !== Object.keys(eventMapping).length) {
  throw new Error("Event UUID targets must be unique");
}
function isUuid(value) {
  const binary = EJSON.serialize(value)?.$binary;
  return binary?.subType === "04" && Buffer.from(binary.base64, "base64").length === 16;
}
function eventUuid(value) {
  if (isUuid(value)) return value;
  if (!(value instanceof ObjectId) || !eventMapping[value.toHexString()]) {
    throw new Error("Missing reviewed mapping or unsupported event ID type");
  }
  return UUID(eventMapping[value.toHexString()]);
}
function accountUuid(value) {
  if (value == null || isUuid(value)) return value;
  if (!(value instanceof ObjectId) || !accountMapping[value.toHexString()]) {
    throw new Error("Missing reviewed createdBy account mapping");
  }
  return UUID(accountMapping[value.toHexString()]);
}
const events = db.getCollection("events");
const archive = db.getCollection("events_v003_archive");
const children = ["seat_maps", "event_sessions", "event_change_requests"];
// Complete preflight before any mutation; do not infer or truncate identity mappings.
events.find({}).forEach(event => {
  const targetId = eventUuid(event._id);
  accountUuid(event.createdBy);
  if (event._id instanceof ObjectId) {
    const target = events.findOne({ _id: targetId });
    if (target && target.migrationV003SourceId?.toHexString() !== event._id.toHexString()) {
      throw new Error("UUID target already belongs to another event");
    }
  }
});
archive.find({}).forEach(event => {
  const target = events.findOne({ _id: eventUuid(event._id) });
  accountUuid(event.createdBy);
  if (target && target.migrationV003SourceId?.toHexString() !== event._id.toHexString()) {
    throw new Error("Archived source conflicts with UUID target");
  }
});
for (const collection of children) {
  db.getCollection(collection).find({}, { eventId: 1 }).forEach(child => {
    const targetId = eventUuid(child.eventId);
    if (!events.findOne({ _id: child.eventId }) && !events.findOne({ _id: targetId })
        && !archive.findOne({ _id: child.eventId })) {
      throw new Error("Orphan event reference must be resolved before migration");
    }
  });
}
printjson({ apply, legacyEvents: events.countDocuments({ _id: { $type: "objectId" } }),
  note: "No personal data is printed; archive contains original business records" });
if (apply) {
  events.find({ _id: { $type: "objectId" } }).forEach(event => {
    archive.updateOne({ _id: event._id }, { $setOnInsert: event }, { upsert: true });
  });
  archive.find({}).forEach(event => {
    const targetId = eventUuid(event._id);
    // Removing only an archived legacy source allows reusing the globally unique slug.
    events.deleteOne({ _id: event._id });
    if (!events.findOne({ _id: targetId })) {
      events.insertOne({ ...event, _id: targetId, createdBy: accountUuid(event.createdBy),
        revision: event.revision ?? NumberLong(0), migrationV003SourceId: event._id });
    }
    for (const collection of children) {
      db.getCollection(collection).updateMany({ eventId: event._id }, { $set: { eventId: targetId } });
    }
  });
  events.find({}).forEach(event => {
    const update = { revision: event.revision ?? NumberLong(0) };
    if (event.createdBy != null) update.createdBy = accountUuid(event.createdBy);
    events.updateOne({ _id: event._id }, { $set: update });
  });
  events.createIndex({ orgId: 1, deletedAt: 1, createdAt: -1, _id: -1 }, { name: "org_event_directory" });
  if (events.countDocuments({ _id: { $type: "objectId" } }) !== 0) throw new Error("Legacy event IDs remain");
  for (const collection of children) {
    if (db.getCollection(collection).countDocuments({ eventId: { $type: "objectId" } }) !== 0) {
      throw new Error("Legacy references remain; keep Catalog stopped");
    }
  }
  print("V003 applied. Reconcile Elasticsearch before reopening public event reads.");
}
