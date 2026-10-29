// mongosh migration. Stop Catalog writes and back up events before APPLY=true.
// Supply an audited mapping: ObjectId hex -> existing Identity organization UUID.
// Example invocation (dry run):
// ORG_ID_MAPPING='{"<old-object-id>":"<identity-uuid>"}' mongosh <uri> --file <this-file>
// Set APPLY=true only after reviewing the dry-run output.
const mapping = JSON.parse(process.env.ORG_ID_MAPPING || "{}");
const apply = process.env.APPLY === "true";
const events = db.getCollection("events");
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
for (const [oldId, uuid] of Object.entries(mapping)) {
  if (!/^[0-9a-f]{24}$/i.test(oldId) || !uuidPattern.test(uuid)) {
    throw new Error("Invalid ObjectId-to-UUID mapping");
  }
}
// Validate every source value before writing anything. UUID bytes cannot be
// derived from an ObjectId; unmapped values must stop the migration.
const groups = events.aggregate([
  { $group: { _id: "$orgId", count: { $sum: 1 } } }
]).toArray();
for (const group of groups) {
  const value = group._id;
  if (value instanceof ObjectId) {
    if (!mapping[value.toHexString()]) {
      throw new Error("Missing verified mapping for organization " + value.toHexString());
    }
  } else {
    const binary = EJSON.serialize(value)?.$binary;
    if (!binary || binary.subType !== "04" || Buffer.from(binary.base64, "base64").length !== 16) {
      throw new Error("Unexpected organization identity type; resolve before applying");
    }
  }
}
for (const group of groups) {
  if (!(group._id instanceof ObjectId)) continue;
  const oldId = group._id.toHexString();
  printjson({ oldId, uuid: mapping[oldId], events: group.count, apply });
  if (apply) {
    // Compare the original value so a rerun never rewrites migrated records.
    events.updateMany({ orgId: group._id }, { $set: { orgId: UUID(mapping[oldId]) } });
  }
}
if (apply && events.countDocuments({ orgId: { $type: "objectId" } }) !== 0) {
  throw new Error("Unmigrated ObjectIds remain; keep Catalog stopped and inspect");
}
