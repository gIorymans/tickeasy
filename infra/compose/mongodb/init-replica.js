// Initialize only an unconfigured single-node dev replica set, then await PRIMARY.
try {
  const status = rs.status();
  if (status.set !== 'rs0') throw new Error('Unexpected replica set name');
} catch (error) {
  if (error.code !== 94 && error.codeName !== 'NotYetInitialized') throw error;
  const result = rs.initiate({
    _id: 'rs0',
    members: [{ _id: 0, host: 'mongodb:27017' }]
  });
  if (!result.ok) throw new Error('Replica set initialization failed');
}
let primary = false;
for (let attempt = 0; attempt < 60; attempt++) {
  if (db.adminCommand({ hello: 1 }).isWritablePrimary) {
    primary = true;
    break;
  }
  sleep(1000);
}
if (!primary) throw new Error('MongoDB did not become PRIMARY within 60 seconds');
print('MongoDB rs0 is PRIMARY');
