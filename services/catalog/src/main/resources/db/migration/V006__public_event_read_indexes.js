// Run in the Catalog database after V004; additive and safe with writers running.
// Spring Boot does not create @Indexed indexes automatically, so the public slug lookup
// (GET events/{slug}) and the search synchronization need these indexes explicitly.
if (db.getName() !== 'catalog') throw new Error('Select the catalog database');

function ensureIndex(collection, keys, options) {
  const wanted = JSON.stringify(keys);
  const existing = db.getCollection(collection).getIndexes().find(i => JSON.stringify(i.key) === wanted);
  if (existing) {
    print('Index on ' + collection + ' ' + wanted + ' already exists as ' + existing.name);
    return;
  }
  db.getCollection(collection).createIndex(keys, options);
}

ensureIndex('events', {slug: 1}, {name: 'event_slug_unique', unique: true});
ensureIndex('events', {status: 1, deletedAt: 1, _id: 1}, {name: 'event_status_sync'});
ensureIndex('event_sessions', {eventId: 1, deletedAt: 1, startsAt: 1, sessionNo: 1},
  {name: 'event_sessions_active_schedule'});
