// Run in the Catalog database after V006; additive, idempotent and safe with writers running.
// Spring Boot does not create @Indexed indexes automatically, so the admin category and
// featured-event APIs need these indexes explicitly:
// - categories.slug unique: slug conflicts answer 409 CATALOG_CATEGORY_SLUG_CONFLICT.
// - featured_events.eventId unique: an event is pinned at most once.
// - featured_events.displayOrder: admin list in display order.
// Then events already flagged isFeatured=true (older data) get a featured_events entry, appended
// in _id order, so the admin list and events.isFeatured agree.
if (db.getName() !== 'catalog') throw new Error('Select the catalog database');

function ensureIndex(collection, keys, options) {
  if (!db.getCollectionNames().includes(collection)) {
    db.createCollection(collection);
  }
  const wanted = JSON.stringify(keys);
  const existing = db.getCollection(collection).getIndexes().find(i => JSON.stringify(i.key) === wanted);
  if (existing) {
    print('Index on ' + collection + ' ' + wanted + ' already exists as ' + existing.name);
    return;
  }
  db.getCollection(collection).createIndex(keys, options);
}

ensureIndex('categories', {slug: 1}, {name: 'category_slug_unique', unique: true});
ensureIndex('featured_events', {eventId: 1}, {name: 'featured_event_unique', unique: true});
ensureIndex('featured_events', {displayOrder: 1}, {name: 'featured_event_display_order'});

const last = db.featured_events.find().sort({displayOrder: -1}).limit(1).toArray();
let nextOrder = last.length === 0 ? 1 : last[0].displayOrder + 1;
let backfilled = 0;
db.events.find({isFeatured: true, deletedAt: null}, {_id: 1}).sort({_id: 1}).forEach(event => {
  if (db.featured_events.countDocuments({eventId: event._id}) > 0) {
    return;
  }
  db.featured_events.insertOne({eventId: event._id, displayOrder: nextOrder, featuredAt: new Date(), featuredBy: null});
  nextOrder += 1;
  backfilled += 1;
});
print('Backfilled ' + backfilled + ' featured_events entries from events.isFeatured');
