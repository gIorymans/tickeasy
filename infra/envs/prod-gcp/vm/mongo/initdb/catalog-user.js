// Runs once, when the image initialises an empty data directory: the application user of
// Catalog, limited to its own database (authSource=catalog in the connection string).
db.getSiblingDB('catalog').createUser({
  user: 'catalog',
  pwd: process.env.CATALOG_PASSWORD,
  roles: [{ role: 'readWrite', db: 'catalog' }],
});
