// Initiate the single-node replica set rs0 once, with the member at the VM's private IP
// (MEMBER_HOST) so clients outside the VM can follow it; then wait for PRIMARY.
const memberHost = process.env.MEMBER_HOST;
try {
  const status = rs.status();
  if (status.set !== 'rs0') throw new Error('Unexpected replica set name');
} catch (error) {
  // 93 InvalidReplicaSetConfig: the disk holds rs0, but its member is the IP of a previous VM.
  // The member is corrected below.
  if (error.code === 93 || error.codeName === 'InvalidReplicaSetConfig') {
    print('rs0 lists another member host; updating it to ' + memberHost);
  } else if (error.code === 94 || error.codeName === 'NotYetInitialized') {
    const result = rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: memberHost }] });
    if (!result.ok) throw new Error('Replica set initialization failed');
  } else {
    throw error;
  }
}

// A recreated VM can get another private IP (profile off releases it); keep the member in step.
const config = rs.conf();
if (config.members[0].host !== memberHost) {
  config.members[0].host = memberHost;
  rs.reconfig(config, { force: true });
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
print('MongoDB rs0 is PRIMARY at ' + memberHost);
