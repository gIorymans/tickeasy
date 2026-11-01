// Run in the Catalog database after V004, with writers stopped and a verified backup.
// Existing ticket classes receive an empty price-tier list without changing their other fields.
if (db.getName() !== 'catalog') throw new Error('Select the catalog database');
db.events.updateMany({}, [
  {$set: {ticketClasses: {$map: {
    input: {$ifNull: ['$ticketClasses', []]},
    as: 'ticket',
    in: {$mergeObjects: [{priceTiers: []}, '$$ticket']}
  }}}}
]);
