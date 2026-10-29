// Run in the Catalog database after V003, with writers stopped and a verified backup.
// Additive migration: legacy sessions remain visible because missing deletedAt matches null.
if (db.getName() !== 'catalog') throw new Error('Select the catalog database');
db.event_sessions.updateMany({createdAt: {$exists: false}}, [
  {$set: {createdAt: {$ifNull: ['$startsAt', '$$NOW']}, updatedAt: '$$NOW', deletedAt: null}}
]);
db.event_sessions.createIndex({eventId: 1, deletedAt: 1, startsAt: 1, sessionNo: 1},
  {name: 'event_sessions_active_schedule'});
db.event_sessions.createIndex({eventId: 1, sessionNo: -1}, {name: 'event_sessions_number'});
// seatMapTemplateId is optional on events. Only PUT seat-map selects and freezes a template.
// Do not infer a source template from legacy session snapshots.
