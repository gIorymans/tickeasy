// Manual local fixture only. Never use production data; pass IDs from an active Identity organization.
// mongosh "$env:CATALOG_MONGO_URI" --file services/catalog/src/main/resources/db/fixtures/event-configuration.js
// Set TICK_EASY_FIXTURE_ORG_ID and TICK_EASY_FIXTURE_ACTOR_ID to existing Identity UUIDs.
if (db.getName() !== 'catalog') throw new Error('Select the catalog database');
const org = process.env.TICK_EASY_FIXTURE_ORG_ID;
const actor = process.env.TICK_EASY_FIXTURE_ACTOR_ID;
if (!org || !actor) throw new Error('Provide Identity organization and ORG_MANAGER actor UUIDs');
const eventId = UUID('00000000-0000-4000-8000-000000000031');
const now = new Date();
db.events.updateOne({_id: eventId}, {$setOnInsert: {
  orgId: UUID(org), createdBy: UUID(actor), slug: 'manual-session-configuration-31',
  name: {vi: 'Sự kiện kiểm tra cấu hình', en: 'Manual configuration event'},
  status: 'DRAFT', revision: NumberLong(0), ticketClasses: [], faqs: [],
  createdAt: now, updatedAt: now, deletedAt: null
}}, {upsert: true});
const owner = db.events.findOne({_id: eventId}, {orgId: 1});
if (!owner.orgId.equals(UUID(org))) throw new Error('Fixture event belongs to another organization');
db.seat_maps.updateOne({_id: ObjectId('507f1f77bcf86cd799439041')}, {$setOnInsert: {
  eventId: eventId, name: 'Manual GA template', isLocked: false, createdAt: now,
  zones: [{id: 'GA', name: 'Standing', color: '#FFCC00', type: 'GA', capacity: 100}]
}}, {upsert: true});
db.event_sessions.updateOne({_id: ObjectId('507f1f77bcf86cd799439042')}, {$setOnInsert: {
  eventId: eventId, sessionNo: 1, status: 'SCHEDULED',
  startsAt: ISODate('2027-12-01T12:00:00Z'), endsAt: ISODate('2027-12-01T15:00:00Z'),
  checkinOpensAt: ISODate('2027-12-01T11:00:00Z'), checkinClosesAt: ISODate('2027-12-01T15:00:00Z'),
  createdAt: now, updatedAt: now, deletedAt: null
}}, {upsert: true});
print('Fixture ready: event 31, template 41, session 42. Use its Identity ORG_MANAGER token.');
