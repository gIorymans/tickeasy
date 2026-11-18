// Offline mongosh migration: stop all Catalog writes and search synchronization; back up Catalog first.
// Session ids (event_sessions._id) and ticket class ids (events.ticketClasses[].id) become canonical
// lowercase UUID strings, the ids Booking and Ticketing store (booking-service.md, ticketing-service.md)
// and EVENT_APPROVED v1 carries. Legacy ObjectIds map deterministically, so every reference can be
// rewritten with the same function and a rerun yields the same ids:
//   5f1b...(24 hex) -> 00000000-5f1b-xxxx-xxxx-xxxxxxxxxxxx (the hex left-padded to 32 digits)
// Dry run is the default and only reports counts. APPLY=true permits writes; never run against a
// shared environment implicitly. Example: APPLY=true mongosh <uri>/catalog --file <file>
// Session _id is immutable: archive the legacy document, remove it, insert the UUID replacement.
// If interrupted, rerun: archived sources whose replacement is missing are replayed.
if (db.getName() !== "catalog") throw new Error("Select the catalog database explicitly");
const apply = process.env.APPLY === "true";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hexPattern = /^[0-9a-f]{24}$/i;

function legacyHex(value) {
  if (value instanceof ObjectId) return value.toHexString();
  if (typeof value === "string" && hexPattern.test(value)) return value.toLowerCase();
  return null;
}
function toUuid(hex) {
  const padded = ("00000000" + hex).toLowerCase();
  return [padded.slice(0, 8), padded.slice(8, 12), padded.slice(12, 16), padded.slice(16, 20), padded.slice(20)].join("-");
}
function migratedId(value) {
  if (typeof value === "string" && uuidPattern.test(value)) return value.toLowerCase();
  const hex = legacyHex(value);
  if (!hex) throw new Error("Unsupported id: " + tojson(value));
  return toUuid(hex);
}

const sessions = db.getCollection("event_sessions");
const archive = db.getCollection("event_sessions_v009_archive");
const events = db.getCollection("events");
const changeRequests = db.getCollection("event_change_requests");

// 1. Preflight: every legacy session maps to a free UUID, and no two sessions collide.
const targets = new Set();
let legacySessions = 0;
sessions.find({}, { _id: 1 }).forEach(doc => {
  const target = migratedId(doc._id);
  if (targets.has(target)) throw new Error("Two sessions map to " + target);
  targets.add(target);
  if (legacyHex(doc._id) !== null) legacySessions++;
});
print(`event_sessions to migrate: ${legacySessions}`);

// 2. Sessions: archive, remove, insert the UUID copy. Replays archived rows first.
function moveSession(source) {
  const target = migratedId(source._id);
  if (sessions.findOne({ _id: target })) {
    sessions.deleteOne({ _id: source._id });
    return;
  }
  archive.replaceOne({ _id: source._id }, source, { upsert: true });
  sessions.deleteOne({ _id: source._id });
  const copy = Object.assign({}, source, { _id: target, migrationV009SourceId: source._id });
  sessions.insertOne(copy);
}
if (apply) {
  archive.find({}).forEach(source => {
    if (!sessions.findOne({ _id: migratedId(source._id) })) moveSession(source);
  });
  sessions.find({}).forEach(doc => {
    if (legacyHex(doc._id) !== null) moveSession(doc);
  });
}

// 3. Ticket classes embedded in events.
let eventsToUpdate = 0;
events.find({ "ticketClasses.0": { $exists: true } }, { ticketClasses: 1 }).forEach(event => {
  const changed = event.ticketClasses.some(ticket => legacyHex(ticket.id) !== null);
  if (!changed) return;
  eventsToUpdate++;
  if (!apply) return;
  const ticketClasses = event.ticketClasses.map(ticket =>
    Object.assign({}, ticket, { id: migratedId(ticket.id) }));
  events.updateOne({ _id: event._id }, { $set: { ticketClasses } });
});
print(`events with legacy ticket class ids: ${eventsToUpdate}`);

// 4. Change requests keep session and ticket class ids inside their field diffs.
const referenceKeys = new Set(["sessionId", "ticketClassId", "ticketTypeId"]);
function rewrite(value) {
  if (Array.isArray(value)) return value.map(rewrite);
  if (value === null || typeof value !== "object" || value instanceof ObjectId || value instanceof Date) {
    return value;
  }
  const result = {};
  for (const [key, inner] of Object.entries(value)) {
    result[key] = referenceKeys.has(key) && legacyHex(inner) !== null ? migratedId(inner) : rewrite(inner);
  }
  return result;
}
let requestsToUpdate = 0;
changeRequests.find({ requestedChanges: { $exists: true } }, { requestedChanges: 1 }).forEach(request => {
  const rewritten = rewrite(request.requestedChanges);
  if (JSON.stringify(rewritten) === JSON.stringify(request.requestedChanges)) return;
  requestsToUpdate++;
  if (apply) changeRequests.updateOne({ _id: request._id }, { $set: { requestedChanges: rewritten } });
});
print(`event_change_requests with legacy references: ${requestsToUpdate}`);

print(apply ? "V009 applied" : "Dry run only; rerun with APPLY=true to write");
