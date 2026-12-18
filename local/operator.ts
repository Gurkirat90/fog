import { LocalStore } from './store.js';
import { audit, reset } from '../app/journey.js';
const store = new LocalStore();
const [command, id] = process.argv.slice(2);
if (command === 'pause' || command === 'resume') {
  store.db.exec('BEGIN; DELETE FROM scheduler; INSERT INTO scheduler VALUES(' + (command === 'pause' ? 1 : 0) + '); COMMIT');
  console.log('Local scheduler:', command);
} else if (id && (command === 'reset' || command === 'trace')) {
  const row = command === 'reset' ? await reset(store,id) : await store.get(id);
  if (!row) throw new Error('Unknown or expired journey');
  console.log(JSON.stringify({...audit(row),
    localInbox:store.db.prepare("SELECT publication, json_extract(alert,'$.key') AS decisionKey, json_extract(alert,'$.message') AS message FROM inbox WHERE json_extract(alert,'$.key') LIKE ?").all(id+'/%')
  },null,2));
} else throw new Error('Use pause, resume, trace TRIP_ID or reset TRIP_ID');
