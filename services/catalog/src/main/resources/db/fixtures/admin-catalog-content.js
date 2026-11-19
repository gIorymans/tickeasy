// Manual fixture for the admin category and featured-event APIs (request files 39-46).
// Run against the Catalog database after migration V007; it is idempotent, only touches the fixed
// IDs below and categories whose slug starts with "fixture-admin-", and restores their state.
//   mongosh "$CATALOG_MONGO_URI" --file services/catalog/src/main/resources/db/fixtures/admin-catalog-content.js
//   FIXTURE_CLEANUP=true mongosh ...      # bash; PowerShell: $env:FIXTURE_CLEANUP="true"
// Organization names come from Identity: org A ...a1 and org B ...b1 of the Identity request seed
// (docs/09-apis/requests/identity/README.md). Event 207 uses an organization Identity does not know.
// The script prints ready-to-paste bodies for the two order APIs, built from the current database.
if (db.getName() !== 'catalog') throw new Error('Select the catalog database');

const ids = {
  categories: ['507f1f77bcf86cd7994392a1', '507f1f77bcf86cd7994392a2'],
  events: Array.from({length: 8}, (_, i) => '00000000-0000-4000-8000-0000000002' + String(i + 1).padStart(2, '0')),
  sessions: ['507f1f77bcf86cd7994392b1', '507f1f77bcf86cd7994392b2', '507f1f77bcf86cd7994392b3']
};
const eventUuids = ids.events.map(id => UUID(id));

db.featured_events.deleteMany({eventId: {$in: eventUuids}});
db.event_sessions.deleteMany({_id: {$in: ids.sessions.map(id => ObjectId(id))}});
db.events.deleteMany({_id: {$in: eventUuids}});
db.categories.deleteMany({_id: {$in: ids.categories.map(id => ObjectId(id))}});
db.categories.deleteMany({slug: /^fixture-admin-/});

if (process.env.FIXTURE_CLEANUP === 'true') {
  print('Admin catalog content fixture removed.');
  quit();
}

// Banners are uploaded to the catalog bucket under fixtures/ (public read, see infra/scripts/init-data.sh).
const assetBase = (process.env.CATALOG_ASSET_BASE_URL || 'http://tickeasy-dev:9000/tickeasy-catalog-assets').replace(/\/+$/, '');
const now = new Date();
const at = (days, hour) => {
  const d = new Date(now.getTime() + days * 86400000);
  d.setUTCHours(hour, 0, 0, 0);
  return d;
};
const text = (vi, en) => ({vi, en});
const orgA = UUID('00000000-0000-4000-8000-0000000000a1');
const orgB = UUID('00000000-0000-4000-8000-0000000000b1');
const unknownOrg = UUID('00000000-0000-4000-8000-0000000002ff');
const creatorId = UUID('00000000-0000-4000-8000-0000000000f2');
const drama = ObjectId(ids.categories[0]);
const forum = ObjectId(ids.categories[1]);

db.categories.insertMany([
  {_id: drama, slug: 'fixture-admin-kich', name: text('Kịch (fixture)', 'Drama (fixture)'), displayOrder: 301, isActive: true},
  {_id: forum, slug: 'fixture-admin-hoi-thao', name: text('Hội thảo (fixture)', 'Forum (fixture)'), displayOrder: 302, isActive: false}
]);

const event = (n, status, extra) => Object.assign({
  _id: UUID(ids.events[n - 1]), orgId: orgA, categoryId: drama,
  slug: 'fixture-admin-event-' + n, status,
  name: text('Sự kiện quản trị ' + n, 'Admin fixture event ' + n),
  venue: {
    name: text('Nhà hát Lớn', 'Opera House'),
    city: {code: 'HN', name: text('Hà Nội', 'Hanoi')},
    address: text('1 Tràng Tiền', '1 Trang Tien'),
    location: {type: 'Point', coordinates: [105.85, 21.02]}, maxCapacity: 800
  },
  description: text('<p>Mô tả</p>', '<p>Description</p>'),
  bannerUrl: assetBase + '/fixtures/admin-banner-' + n + '.jpg',
  saleStartAt: at(-7, 3), saleEndAt: at(30, 3),
  isSalePaused: false, isFeatured: false, minPrice: NumberLong('150000'), maxPrice: NumberLong('300000'),
  rules: text('Quy định', 'Rules'),
  refundPolicy: {type: 'NON_REFUNDABLE', version: 'fixture-1', configVersion: 'fixture-1',
    description: text('Không hoàn vé', 'Non-refundable'), tiers: []},
  faqs: [], ticketClasses: [], cancellation: null, createdBy: creatorId, deletedAt: null,
  revision: NumberLong('1'), createdAt: at(-20, 3), updatedAt: at(-2, 3)
}, extra || {});

db.events.insertMany([
  // 201-203 and 208 are pinned; 203 CANCELLED and 208 COMPLETED stay pinned so the UI can warn.
  event(1, 'PUBLISHED', {isFeatured: true}),
  event(2, 'PUBLISHED', {orgId: orgB, isFeatured: true, isSalePaused: true, pausedAt: at(-1, 3)}),
  event(3, 'CANCELLED', {isFeatured: true}),
  // 204 and 207 can be pinned by POST; 207 has an organization unknown to Identity.
  event(4, 'PUBLISHED', {categoryId: forum}),
  event(5, 'APPROVED'),
  event(6, 'DRAFT', {deletedAt: at(-1, 3)}),
  event(7, 'PUBLISHED', {orgId: unknownOrg}),
  event(8, 'COMPLETED', {isFeatured: true})
]);

const session = (id, n, days) => ({
  _id: ObjectId(id), eventId: UUID(ids.events[n - 1]), sessionNo: 1,
  startsAt: at(days, 12), endsAt: at(days, 15), checkinOpensAt: at(days, 11), checkinClosesAt: at(days, 15),
  seatMapId: null, status: 'SCHEDULED', cancellation: null, deletedAt: null,
  createdAt: at(-20, 3), updatedAt: at(-20, 3)
});
db.event_sessions.insertMany([
  session(ids.sessions[0], 1, 10),
  session(ids.sessions[1], 2, -3),
  session(ids.sessions[2], 4, 12)
]);

const last = db.featured_events.find().sort({displayOrder: -1}).limit(1).toArray();
let order = last.length === 0 ? 1 : last[0].displayOrder + 1;
[1, 2, 3, 8].forEach(n => {
  db.featured_events.insertOne({eventId: UUID(ids.events[n - 1]), displayOrder: order, featuredAt: at(-1, 3), featuredBy: null});
  order += 1;
});

const categoryOrder = db.categories.find({}, {_id: 1}).sort({displayOrder: 1}).toArray().map(c => c._id.toHexString()).reverse();
const featuredOrder = db.featured_events.find({}, {eventId: 1}).sort({displayOrder: 1}).toArray()
  .map(f => f.eventId.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')).reverse();
print('Admin catalog content fixture ready.');
print('Body for PUT /api/v1/admin/categories/order (current order reversed):');
print(JSON.stringify({categoryIds: categoryOrder}));
print('Body for PUT /api/v1/admin/featured-events/order (current order reversed):');
print(JSON.stringify({eventIds: featuredOrder}));
