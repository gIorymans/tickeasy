// Run with mongosh against Catalog. No approval-flow implementation is bypassed in production:
// PUBLISHED fixtures are only for the Sprint 1 read benchmark before Sprint 2 approval exists.
const fs = require('fs');
const fixture = 's1-catalog-load-v1';
if (db.getName() !== 'catalog') throw new Error('Select catalog; use a dedicated deployment for staging');
const count = Number(process.env.LOAD_EVENT_COUNT || 1000);
if (!Number.isInteger(count) || count < 100 || count > 10000) throw new Error('Count must be 100..10000');
const mode = process.env.LOAD_SEED_ACTION || 'seed';
if (!['seed', 'cleanup'].includes(mode)) throw new Error('Invalid seed action');
const marker = {loadTestFixture: fixture};
if (mode === 'cleanup') {
  for (const collection of ['event_sessions', 'events', 'categories', 'load_test_fixtures']) {
    print(JSON.stringify({collection, deleted: db.getCollection(collection).deleteMany(marker).deletedCount}));
  }
  print('Only marked fixture documents removed. Wait for normal search synchronization/cache TTL.');
  quit();
}
const baseDate = process.env.LOAD_SEED_DATE || new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(baseDate)) throw new Error('Invalid ISO seed date');
const epoch = new Date(baseDate + 'T00:00:00Z');
if (Number.isNaN(epoch.getTime()) || epoch.toISOString().slice(0, 10) !== baseDate) throw new Error('Invalid date');
const previous = db.load_test_fixtures.findOne({_id: fixture});
if (previous && previous.loadTestFixture !== fixture) throw new Error('Fixture metadata identifier collision');
if (previous && (previous.count !== count || previous.baseDate !== baseDate)) {
  throw new Error('Fixture configuration differs. Cleanup this fixture before changing count/date.');
}
const at = (days, hours = 12) => new Date(epoch.getTime() + days * 86400000 + hours * 3600000);
const text = value => ({vi: value, en: value});
const eventId = i => 'a51ca710-0000-4000-8000-' + String(i).padStart(12, '0');
const uuid = i => UUID(eventId(i));
const objectId = (kind, i) => ObjectId('a51ca710' + kind + i.toString(16).padStart(14, '0'));
const kinds = ['music', 'sports', 'tech', 'art'];
const cities = ['HCM', 'HN', 'DN', 'DL'];
const categories = kinds.map((kind, i) => ({
  _id: objectId('01', i), slug: 'loadtests1-' + kind, name: text('Loadtests1 ' + kind),
  displayOrder: 9000 + i, isActive: true, ...marker,
}));
const events = [], sessions = [], publicEvents = [], excludedSlugs = [];
for (let i = 1; i <= count; i++) {
  const category = categories[i % 4];
  const city = cities[Math.floor(i / 4) % 4];
  const status = i % 20 === 0 ? 'DRAFT' : 'PUBLISHED';
  const past = i % 20 === 1;
  const slug = 'loadtests1-event-' + String(i).padStart(5, '0');
  const price = (i % 12) * 100000;
  const ticketClasses = Array.from({length: 1 + i % 3}, (_, n) => ({
    id: objectId('03', i * 10 + n), name: text('Ticket ' + n), price: NumberLong(String(price + n * 50000)),
    totalQuantity: 1000, seatType: 'GA', zones: [], maxPerOrder: 4,
    saleStartAt: at(-7), saleEndAt: at(90), priceTiers: [], groupDiscounts: [],
  }));
  events.push({
    _id: uuid(i), orgId: uuid(900001), createdBy: uuid(900002), categoryId: category._id,
    slug, status, name: text('Loadtests1 ' + kinds[i % 4] + ' concert ' + String(i).padStart(5, '0')),
    venue: {name: text('Loadtest venue ' + i % 20), city: {code: city, name: text(city)},
      address: text('Synthetic address'), location: {type: 'Point', coordinates: [106.7, 10.78]}, maxCapacity: 3000},
    description: text('<p>' + 'Synthetic event description. '.repeat([40, 150, 450][i % 3]) + '</p>'),
    bannerUrl: 'https://example.invalid/loadtests1/' + i + '.jpg',
    saleStartAt: at(-7), saleEndAt: at(90), isSalePaused: i % 17 === 0, isFeatured: i % 7 === 0,
    minPrice: NumberLong(String(price)), maxPrice: NumberLong(String(price + (ticketClasses.length - 1) * 50000)),
    rules: text('Synthetic rules'), refundPolicy: {type: 'NON_REFUNDABLE', version: 'load-v1',
      configVersion: 'load-v1', description: text('No refunds'), tiers: []},
    salesPolicy: {maxTicketsPerAccount: 4, waitingRoomEnabled: false, recipientIdentityRequired: false},
    faqs: [{question: text('Synthetic question'), answer: text('Synthetic answer')}],
    ticketClasses, revision: NumberLong('1'), deletedAt: null, cancellation: null,
    createdAt: at(-14), updatedAt: at(-1), ...marker,
  });
  for (let n = 0; n < 1 + i % 3; n++) {
    const start = at(past ? -30 - n : 7 + i % 60 + n);
    sessions.push({_id: objectId('02', i * 10 + n), eventId: uuid(i), sessionNo: n + 1,
      startsAt: start, endsAt: new Date(start.getTime() + 7200000),
      checkinOpensAt: new Date(start.getTime() - 3600000),
      checkinClosesAt: new Date(start.getTime() + 3600000),
      status: past ? 'COMPLETED' : 'SCHEDULED', seatMapId: null,
      cancellation: null, deletedAt: null, createdAt: at(-14), updatedAt: at(-1), ...marker});
  }
  if (status === 'PUBLISHED' && !past) publicEvents.push({id: eventId(i), slug, city, category: category.slug});
  else excludedSlugs.push({slug, reason: status === 'DRAFT' ? 'draft' : 'past'});
}
// Check every identifier/slug before writing, including interrupted previous seed attempts.
for (const [name, documents] of [['categories', categories], ['events', events], ['event_sessions', sessions]]) {
  const ids = documents.map(doc => doc._id);
  if (db.getCollection(name).countDocuments({_id: {$in: ids}, loadTestFixture: {$ne: fixture}})) {
    throw new Error('Identifier collision in ' + name);
  }
  if (name !== 'event_sessions' && db.getCollection(name).countDocuments({
    slug: {$in: documents.map(doc => doc.slug)}, loadTestFixture: {$ne: fixture},
  })) throw new Error('Slug collision in ' + name);
}
db.load_test_fixtures.replaceOne({_id: fixture}, {_id: fixture, count, baseDate, ...marker}, {upsert: true});
for (const [name, documents] of [['categories', categories], ['events', events], ['event_sessions', sessions]]) {
  for (let start = 0; start < documents.length; start += 200) {
    db.getCollection(name).bulkWrite(documents.slice(start, start + 200).map(doc => ({
      replaceOne: {filter: {_id: doc._id}, replacement: doc, upsert: true},
    })), {ordered: true});
  }
}
const listCases = [];
for (const category of categories) for (const city of cities) {
  const expectedTotal = publicEvents.filter(e => e.city === city && e.category === category.slug).length;
  for (const sort of ['minPrice', '-minPrice']) for (const page of [0, 1]) {
    if (expectedTotal <= page * 20) continue;
    listCases.push({query: `category=${category.slug}&city=${city}&sort=${sort}&page=${page}&size=20`,
      category: category.slug, city, expectedTotal, page, size: 20});
  }
}
const suggestionQueries = [...new Set([
  ...kinds.map(kind => 'loadtests1 ' + kind),
  ...publicEvents.map(event => 'loadtests1 ' + event.category.replace('loadtests1-', '')
    + ' concert ' + event.slug.slice(-5, -2)),
])];
const manifest = {fixture, count, baseDate, sessions: sessions.length, publicEvents, excludedSlugs, listCases,
  suggestions: suggestionQueries, slugPrefix: 'loadtests1-event-'};
db.load_test_fixtures.replaceOne({_id: fixture}, {_id: fixture, count, baseDate, ...marker}, {upsert: true});
fs.writeFileSync(process.env.LOAD_MANIFEST_PATH || '/tmp/s1-catalog-load-data.json', JSON.stringify(manifest, null, 2));
print(JSON.stringify({fixture, count, sessions: sessions.length, publicCount: publicEvents.length,
  listCases: listCases.length, baseDate}));
