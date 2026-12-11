import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { handleWorkspaceRequest } from '../server/workspace.mjs';

// Real SQLite is the storage oracle. This fixture only adapts its sync API to D1.
class SqliteD1Statement {
  constructor(owner, sql, values = []) { this.owner = owner; this.sql = sql; this.values = values; }
  bind(...values) { return new SqliteD1Statement(this.owner, this.sql, values); }
  statement() { return this.owner.sqlite.prepare(this.sql); }
  async first(column) { const row = this.statement().get(...this.values); return row ? (column ? row[column] : { ...row }) : null; }
  async all() { return { success: true, results: this.statement().all(...this.values).map(row => ({ ...row })) }; }
  runNow() { const result = this.statement().run(...this.values); return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } }; }
  async run() { return this.runNow(); }
}
class SqliteD1 {
  constructor(filename = ':memory:') { this.sqlite = new DatabaseSync(filename); }
  prepare(sql) { return new SqliteD1Statement(this, sql); }
  async exec(sql) { this.sqlite.exec(sql); return { count: 0, duration: 0 }; }
  async batch(statements) {
    this.sqlite.exec('BEGIN');
    try {
      const results = statements.map(statement => {
        if (statement.owner !== this) throw new Error('Statement belongs to another database.');
        return statement.runNow();
      });
      this.sqlite.exec('COMMIT'); return results;
    } catch (error) { this.sqlite.exec('ROLLBACK'); throw error; }
  }
  close() { this.sqlite.close(); }
}

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.resolve(root, '.test-build/cloud-workspace-check');
const compiled = spawnSync(process.execPath, [require.resolve('typescript/bin/tsc'), 'src/lib/cloud-workspace.ts', '--outDir', output, '--target', 'es2020', '--module', 'commonjs', '--esModuleInterop', '--skipLibCheck', '--strict'], { cwd: root, encoding: 'utf8' });
assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
const { CloudWorkspaceController, CLOUD_BASE_KEY, CLOUD_PENDING_CONFLICT_KEY, validCloudSnapshot } = require(path.join(output, 'lib/cloud-workspace.js'));
const { isWorkspaceBackup } = require(path.join(output, 'lib/storage.js'));
const migration = readFileSync(new URL('../drizzle/0001_research_workspace.sql', import.meta.url), 'utf8');

let checks = 0, failures = 0;
const equal = (actual, expected, label) => { assert.deepEqual(actual, expected, label); checks++; };
const okay = (actual, label) => { assert.ok(actual, label); checks++; };
const clone = value => structuredClone(value);
const initial = () => ({ version: 1, records: {}, custom: [], symbols: ['SPY', 'QQQ'] });
const note = text => ({ note: text, checked: [], status: 'observing', starred: false });
const withNote = (key, text) => ({ ...initial(), records: { [key]: note(text) } });
const user = 'fixture-authenticated-user-a';
const otherUser = 'fixture-authenticated-user-b';
const origin = 'https://calendar.test';
class MemoryStorage {
  data = new Map();
  getItem(key) { return this.data.get(key) ?? null; }
  setItem(key, value) { this.data.set(key, value); }
}
function request(pathname = '/api/workspace', options = {}) {
  const { identity = user, headers, ...init } = options;
  const values = new Headers(headers);
  if (identity !== null) values.set('oai-authenticated-user-id', identity);
  return new Request(origin + pathname, { ...init, headers: values });
}
const route = (env, pathname, options) => handleWorkspaceRequest(request(pathname, options), env, isWorkspaceBackup);
async function read(env, identity = user) { const response = await route(env, '/api/workspace', { identity }); return response.json(); }
async function save(env, expectedRevision, data, extra = {}) {
  const response = await route(env, '/api/workspace', { method: 'PUT', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ expectedRevision, data }), ...extra });
  return { status: response.status, body: await response.json() };
}
async function withDatabase(callback) {
  const DB = new SqliteD1();
  await DB.exec(migration);
  try { await callback({ DB }); } finally { DB.close(); }
}
async function test(name, callback) {
  try { await callback(); console.log(`PASS ${name}`); }
  catch (error) { failures++; console.error(`FAIL ${name}: ${error.stack || error}`); }
}
function transport(env, identity = user) {
  return async (url, init = {}) => route(env, url, { ...init, identity, headers: { ...Object.fromEntries(new Headers(init.headers)), ...(init.method === 'PUT' ? { origin } : {}) } });
}
function client(env, local, options = {}) {
  let current = clone(local);
  let writable = true;
  const storage = options.storage || new MemoryStorage();
  if (options.base) storage.setItem(CLOUD_BASE_KEY, JSON.stringify(options.base));
  const controller = new CloudWorkspaceController({ initial: initial(), getLocal: () => current, setLocal: next => { current = clone(next); }, canWrite: () => writable, fetcher: options.fetcher || transport(env), storage });
  return { controller, storage, get local() { return current; }, set local(value) { current = clone(value); }, setWritable(value) { writable = value; } };
}
async function settle(predicate, label) {
  for (let step = 0; step < 100; step++) { if (await predicate()) return; await new Promise(resolve => setImmediate(resolve)); }
  assert.fail(`Did not settle: ${label}`);
}

await test('D1 empty read, first insert and canonical persisted data', () => withDatabase(async env => {
  equal(await read(env), { revision: 0, data: null, updatedAt: null, durable: true }, 'Empty durable database is not synthetic workspace data');
  const data = { ...withNote('event-a', 'browser migration'), _sync: { localOnly: true } };
  const saved = await save(env, 0, data);
  equal(saved.status, 200, 'First CAS insert succeeds');
  equal(saved.body.revision, 1, 'First revision is 1');
  equal(saved.body.data, withNote('event-a', 'browser migration'), 'Browser-only sync metadata is excluded');
  equal((await read(env)).data, saved.body.data, 'D1 read back is exact');
  equal(env.DB.sqlite.prepare('SELECT COUNT(*) count FROM icmf_research_workspace').get().count, 1, 'One SQL row is persisted');
  okay(Number.isFinite(Date.parse(saved.body.updatedAt)), 'Acknowledgement contains a real timestamp');
  const response = await route(env, '/api/workspace');
  equal(response.headers.get('cache-control'), 'private, no-store', 'Private records are not cached');
}));

await test('CAS rejection, competing writes and immutable old revisions', () => withDatabase(async env => {
  const a = withNote('event-a', 'first');
  equal((await save(env, 0, a)).status, 200, 'Seed write succeeds');
  const stale = await save(env, 0, withNote('event-b', 'stale first insert'));
  equal(stale.status, 409, 'Stale first insert is rejected');
  equal(stale.body.data, a, '409 returns the current complete remote branch');
  equal((await read(env)).data, a, 'Rejected write cannot overwrite existing SQL data');
  const b = withNote('event-a', 'second');
  equal((await save(env, 1, b)).body.revision, 2, 'Expected revision advances once');
  const competing = await Promise.all([save(env, 2, withNote('event-c', 'writer one')), save(env, 2, withNote('event-d', 'writer two'))]);
  equal(competing.map(result => result.status).sort(), [200, 409], 'Exactly one concurrent CAS writer is accepted');
  const winner = competing.find(result => result.status === 200);
  equal(winner.body.revision, 3, 'Successful acknowledgement belongs to its own committed revision');
  equal((await read(env)).data, winner.body.data, 'SQL current matches the acknowledged winner');
  const history = await (await route(env, '/api/workspace/history')).json();
  equal(history.history.map(entry => entry.revision), [2, 1], 'History is newest first and revisions are unique');
  equal(history.history[0].data, b, 'Revision 2 remains immutable');
  equal(history.history[1].data, a, 'First write remains recoverable');
}));

await test('History endpoint bounds read size to latest 20 prior revisions', () => withDatabase(async env => {
  for (let revision = 0; revision < 26; revision++) equal((await save(env, revision, withNote('event-a', `revision-${revision + 1}`))).status, 200, 'Revision persisted');
  const result = await (await route(env, '/api/workspace/history')).json();
  equal(result.history.length, 20, 'Read limit is 20');
  equal(result.history.map(entry => entry.revision), Array.from({ length: 20 }, (_, i) => 25 - i), 'Prior revisions are ordered and do not include current');
  equal((await read(env)).revision, 26, 'Current record remains independent of history limit');
}));

await test('Invalid JSON/shape/revision/large payload preserves original D1 state', () => withDatabase(async env => {
  const data = withNote('event-a', 'valid original');
  await save(env, 0, data);
  const badInputs = ['null', '{', '[]', JSON.stringify({ expectedRevision: '1', data }), JSON.stringify({ expectedRevision: -1, data }), JSON.stringify({ expectedRevision: 1, data: { ...data, records: { broken: { note: 7 } } } }), JSON.stringify({ expectedRevision: 1, data: { ...data, version: 2 } })];
  for (const body of badInputs) equal((await route(env, '/api/workspace', { method: 'PUT', headers: { origin }, body })).status, 400, `Rejected invalid input ${body.slice(0, 25)}`);
  equal((await route(env, '/api/workspace', { method: 'PUT', headers: { origin, 'content-length': '1000001' }, body: '{}' })).status, 413, 'Oversized declared body rejected');
  equal((await route(env, '/api/workspace', { method: 'PUT', headers: { origin }, body: 'x'.repeat(1_000_001) })).status, 413, 'Actual body size is bounded even without content length');
  equal((await read(env)).data, data, 'Invalid payloads do not alter records');
  equal((await read(env)).revision, 1, 'Invalid payloads do not advance revision');
}));

await test('Trusted identity, private scope and exact same-origin writes', () => withDatabase(async env => {
  for (const pathname of ['/api/workspace', '/api/workspace/history']) equal((await route(env, pathname, { identity: null })).status, 401, 'No identity cannot read personal data');
  equal((await save(env, 0, initial(), { identity: null })).status, 401, 'No identity cannot write');
  for (const value of [null, 'https://evil.test', 'http://calendar.test', 'https://calendar.test:8443', 'null']) {
    equal((await save(env, 0, initial(), { headers: value === null ? {} : { origin: value } })).status, 403, `Foreign/absent origin ${value} cannot mutate`);
  }
  const a = withNote('same-event', 'user A'), b = withNote('same-event', 'user B');
  equal((await save(env, 0, a)).status, 200, 'User A writes own row');
  equal((await read(env, otherUser)).data, null, 'User B does not see A data');
  equal((await save(env, 0, b, { identity: otherUser })).status, 200, 'User B has an independent CAS sequence');
  equal((await read(env)).data, a, 'A remains isolated');
  equal((await read(env, otherUser)).data, b, 'B reads own record');
  await save(env, 1, withNote('same-event', 'user A revision2'));
  equal((await (await route(env, '/api/workspace/history', { identity: otherUser })).json()).history, [], 'History is partitioned by authenticated user');
  for (const pathname of ['/api/workspace', '/api/workspace/history']) equal((await route({ ...env, ICMF_PUBLIC_SITE: 'true' }, pathname)).status, 403, 'Public deployment cannot expose personal records');
  equal((await save({ ...env, ICMF_PUBLIC_SITE: 'true' }, 2, a)).status, 403, 'Public mode rejects personal saves');
}));

await test('Unsupported methods, no DB and real SQL transaction rollback', () => withDatabase(async env => {
  equal(await route(env, '/unrelated'), null, 'Other router can handle unrelated paths');
  equal((await route(env, '/api/workspace', { method: 'PATCH' })).status, 405, 'Unsupported method rejected');
  equal((await route(env, '/api/workspace/history', { method: 'PUT' })).status, 405, 'History is read-only');
  const missing = await route({}, '/api/workspace');
  equal(missing.status, 503, 'No DB reports unavailable');
  equal((await missing.json()).durable, false, 'Memory-only fallback never claims durability');
  const data = withNote('event-a', 'before transaction');
  await save(env, 0, data);
  const brokenBatchDB = { prepare: env.DB.prepare.bind(env.DB), batch: statements => env.DB.batch([statements[0], env.DB.prepare('UPDATE nonexistent_workspace_table SET revision = 7')]) };
  equal((await save({ DB: brokenBatchDB }, 1, withNote('event-a', 'must not commit'))).status, 503, 'SQL exception is visible as failed save');
  equal((await read(env)).data, data, 'Failed transaction leaves original workspace intact');
  equal(env.DB.sqlite.prepare('SELECT COUNT(*) count FROM icmf_research_history').get().count, 0, 'Earlier history statement was rolled back too');
  equal((await route({ DB: { prepare() { throw Error('unavailable'); } } }, '/api/workspace')).status, 503, 'Read failure reports unavailable');
}));

await test('Controller migrates first browser workspace and new device reads it', () => withDatabase(async env => {
  const data = withNote('event-a', 'existing browser observation');
  const a = client(env, data);
  await a.controller.sync();
  equal(a.controller.state.status, 'saved', 'First migration succeeds');
  equal((await read(env)).data, data, 'Actual SQL stores existing browser record');
  equal(a.local, data, 'Local valid copy remains intact');
  equal(JSON.parse(a.storage.getItem(CLOUD_BASE_KEY)).data, data, 'Sync base remembers exact server acknowledgement');
  const b = client(env, initial());
  await b.controller.sync();
  equal(b.local, data, 'A new independent browser downloads cloud observations');
  equal(b.controller.state.revision, 1, 'New device does not create an unnecessary revision');
  a.controller.stop(); b.controller.stop();
}));

await test('Controller three-way merge retries a real 409 without losing independent edits', () => withDatabase(async env => {
  const base = (await save(env, 0, withNote('base', 'shared'))).body;
  const left = clone(base.data), right = clone(base.data);
  left.records.a = note('device A'); right.records.b = note('device B');
  let reads = 0, release;
  const bothRead = new Promise(resolve => { release = resolve; });
  const native = transport(env);
  const concurrent = async (url, init) => {
    const response = await native(url, init);
    if (!init?.method && ++reads <= 2) { if (reads === 2) release(); await bothRead; }
    return response;
  };
  const a = client(env, left, { base, fetcher: concurrent }), b = client(env, right, { base, fetcher: concurrent });
  await Promise.all([a.controller.sync(), b.controller.sync()]);
  const remote = await read(env);
  equal(remote.revision, 3, 'One initial winner plus one retry, not blind overwrite');
  equal(remote.data.records, { base: note('shared'), a: note('device A'), b: note('device B') }, 'Both devices independent edits survive SQL CAS');
  equal(a.controller.state.conflicts.length + b.controller.state.conflicts.length, 0, 'Independent record additions do not create false conflicts');
  await a.controller.sync(); await b.controller.sync();
  equal(a.local, remote.data, 'First device converges'); equal(b.local, remote.data, 'Second device converges');
  a.controller.stop(); b.controller.stop();
}));

for (const choice of ['local', 'incoming']) await test(`Same-record conflict preserves both branches and resolves ${choice}`, () => withDatabase(async env => {
  const base = (await save(env, 0, withNote('event-a', 'shared base'))).body;
  await save(env, 1, withNote('event-a', 'remote branch'));
  const local = withNote('event-a', 'local branch'), a = client(env, local, { base });
  await a.controller.sync();
  equal(a.controller.state.status, 'conflict', 'Conflicting record pauses writes');
  equal(a.controller.state.conflicts.length, 1, 'One precise record conflict is surfaced');
  equal(a.controller.state.conflicts[0].local.note, 'local branch', 'Local branch preserved');
  equal(a.controller.state.conflicts[0].incoming.note, 'remote branch', 'Remote branch preserved');
  equal((await read(env)).revision, 2, 'Conflict does not silently overwrite remote');
  const preserved = JSON.parse(a.storage.getItem('icmf-cloud-conflict-v1'));
  equal(preserved.local.records['event-a'].note, 'local branch', 'Local conflict recovery copy persisted');
  equal(preserved.incoming.records['event-a'].note, 'remote branch', 'Remote conflict recovery copy persisted');
  a.controller.resolve(a.controller.state.conflicts[0].id, choice);
  await settle(() => a.controller.state.status === 'saved', 'conflict resolution');
  equal((await read(env)).data.records['event-a'].note, choice === 'local' ? 'local branch' : 'remote branch', 'Explicit selection is honored');
  equal(a.controller.state.conflicts, [], 'Conflict list clears after explicit resolution');
  equal(a.storage.getItem('icmf-cloud-conflict-v1'), JSON.stringify(preserved), 'Unchosen branch remains available after resolution');
  a.controller.stop();
}));

await test('Refreshing an unresolved conflict restores the choice and never silently overwrites D1', () => withDatabase(async env => {
  const base = (await save(env, 0, withNote('event-a', 'shared base'))).body;
  await save(env, 1, withNote('event-a', 'remote branch'));
  const a = client(env, withNote('event-a', 'local branch'), { base });
  await a.controller.sync();
  equal(a.controller.state.status, 'conflict', 'Original controller detects a conflict');
  equal(JSON.parse(a.storage.getItem(CLOUD_BASE_KEY)), base, 'Unresolved conflict cannot advance the persistent merge base');
  const archived = a.storage.getItem('icmf-cloud-conflict-v1');
  a.controller.stop();
  let requests = 0;
  const native = transport(env), b = client(env, a.local, { storage: a.storage, fetcher: async (url, init) => { requests++; return native(url, init); } });
  equal(b.controller.state.status, 'conflict', 'Constructor restores unresolved status before a fetch');
  equal(b.controller.state.conflicts.map(item => item.id), ['record:event-a'], 'Constructor restores the exact pending item');
  await b.controller.sync();
  equal(requests, 0, 'Reloaded conflict blocks GET and PUT until an explicit choice');
  equal((await read(env)).revision, 2, 'Reload never creates a silent overwrite revision');
  equal((await read(env)).data.records['event-a'].note, 'remote branch', 'Unchosen remote text remains intact');
  b.controller.resolve('record:event-a', 'incoming');
  await settle(() => b.controller.state.status === 'saved', 'refreshed incoming choice');
  equal(b.local.records['event-a'].note, 'remote branch', 'Explicit incoming choice restores remote text locally');
  equal(JSON.parse(b.storage.getItem(CLOUD_PENDING_CONFLICT_KEY)), null, 'Resolved conflicts clear the active marker');
  equal(b.storage.getItem('icmf-cloud-conflict-v1'), archived, 'The original branch archive survives active-marker cleanup');
  b.controller.stop();
  const c = client(env, b.local, { storage: b.storage });
  await c.controller.sync();
  equal(c.controller.state.status, 'saved', 'Reload after explicit resolution does not reopen the same conflict');
  equal(c.controller.state.conflicts, [], 'Resolved marker remains inactive');
  c.controller.stop();
}));

await test('Partial conflict resolution survives refresh and the local choice retains later typing', () => withDatabase(async env => {
  const shared = { ...initial(), records: { a: note('base A'), b: note('base B') } };
  const base = (await save(env, 0, shared)).body;
  const remote = { ...initial(), records: { a: note('remote A'), b: note('remote B'), independent: note('remote-only record') } };
  await save(env, 1, remote);
  const local = { ...initial(), records: { a: note('local A'), b: note('local B') } }, a = client(env, local, { base });
  await a.controller.sync();
  equal(a.controller.state.conflicts.length, 2, 'Both independently changed records require a choice');
  a.controller.resolve('record:a', 'incoming');
  equal(a.controller.state.conflicts.map(item => item.id), ['record:b'], 'First explicit choice leaves only the other item pending');
  equal(a.local.records.a.note, 'remote A', 'Chosen incoming version is applied immediately');
  equal(a.local.records.independent.note, 'remote-only record', 'Conflict merging preserves independent remote additions');
  a.local = { ...a.local, records: { ...a.local.records, b: note('local B typed after conflict') } };
  a.controller.stop();
  const b = client(env, a.local, { storage: a.storage });
  equal(b.controller.state.status, 'conflict', 'Partial resolution reload remains paused');
  equal(b.controller.state.conflicts.map(item => item.id), ['record:b'], 'Reload does not ask again about the resolved first item');
  await b.controller.sync();
  equal((await read(env)).revision, 2, 'Partial resolution cannot write the cloud prematurely');
  equal(b.local.records.a.note, 'remote A', 'The earlier explicit selection survives refresh');
  b.controller.resolve('record:b', 'local');
  await settle(() => b.controller.state.status === 'saved', 'partial refreshed local choice');
  const saved = await read(env);
  equal(saved.data.records.a.note, 'remote A', 'Earlier incoming choice stays selected in D1');
  equal(saved.data.records.b.note, 'local B typed after conflict', 'Keep-local uses current text rather than the initial conflict capture');
  equal(saved.data.records.independent.note, 'remote-only record', 'Independent addition remains in the final durable revision');
  equal(JSON.parse(b.storage.getItem(CLOUD_PENDING_CONFLICT_KEY)), null, 'All explicit choices clear the active marker');
  equal(JSON.parse(b.storage.getItem(CLOUD_BASE_KEY)).data, saved.data, 'Acknowledged base converges after the last choice');
  b.controller.stop();
}));

await test('Failure to persist a conflict marker still leaves the old base safe across refresh', () => withDatabase(async env => {
  const base = (await save(env, 0, withNote('event-a', 'shared base'))).body;
  await save(env, 1, withNote('event-a', 'remote branch'));
  const storage = new MemoryStorage();
  storage.setItem(CLOUD_BASE_KEY, JSON.stringify(base));
  const normalSet = storage.setItem.bind(storage);
  storage.setItem = (key, value) => { if (key === CLOUD_PENDING_CONFLICT_KEY) throw Error('quota'); normalSet(key, value); };
  const a = client(env, withNote('event-a', 'local branch'), { storage });
  await a.controller.sync();
  equal(a.controller.state.status, 'conflict', 'Storage failure still pauses the current controller');
  equal(JSON.parse(storage.getItem(CLOUD_BASE_KEY)), base, 'Unpersisted marker never advances the saved base');
  a.controller.stop();
  const b = client(env, a.local, { storage });
  await b.controller.sync();
  equal(b.controller.state.status, 'conflict', 'Old base redetects the conflict after reload');
  equal((await read(env)).revision, 2, 'Marker write failure cannot trigger a silent PUT on reload');
  equal((await read(env)).data.records['event-a'].note, 'remote branch', 'Cloud text remains untouched');
  b.controller.stop();
}));

await test('A failed local save cannot clear a conflict or advance the merge base', () => withDatabase(async env => {
  const base = (await save(env, 0, withNote('event-a', 'shared base'))).body;
  await save(env, 1, withNote('event-a', 'remote branch'));
  const storage = new MemoryStorage();
  storage.setItem(CLOUD_BASE_KEY, JSON.stringify(base));
  let current = withNote('event-a', 'local branch'), reject = true;
  const controller = new CloudWorkspaceController({ initial: initial(), storage, getLocal: () => current, setLocal: next => { current = clone(next); return !reject; }, canWrite: () => true, fetcher: transport(env) });
  await controller.sync();
  controller.resolve('record:event-a', 'incoming');
  equal(controller.state.status, 'conflict', 'Failed durable browser write keeps the conflict active');
  equal(controller.state.conflicts.length, 1, 'Explicit choice remains pending until its recovery copy saves');
  okay(controller.state.error.includes('尚未保存'), 'The failed choice is explained');
  equal(JSON.parse(storage.getItem(CLOUD_BASE_KEY)), base, 'Failed browser save never advances the persisted base');
  equal(JSON.parse(storage.getItem(CLOUD_PENDING_CONFLICT_KEY)).conflicts.length, 1, 'Active marker stays available across refresh');
  equal((await read(env)).revision, 2, 'No cloud write occurs while the local choice is unprotected');
  reject = false;
  controller.resolve('record:event-a', 'incoming');
  await settle(() => controller.state.status === 'saved', 'local storage recovery');
  equal(current.records['event-a'].note, 'remote branch', 'Retry applies the selected protected version');
  equal(JSON.parse(storage.getItem(CLOUD_PENDING_CONFLICT_KEY)), null, 'Only a successful local save clears the active marker');
  controller.stop();
}));

await test('An unsuccessful local merge save cannot acknowledge or rebase cloud content', () => withDatabase(async env => {
  const base = (await save(env, 0, withNote('event-a', 'shared base'))).body;
  await save(env, 1, { ...base.data, records: { ...base.data.records, remote: note('remote addition') } });
  const storage = new MemoryStorage(); storage.setItem(CLOUD_BASE_KEY, JSON.stringify(base));
  let current = clone(base.data);
  const controller = new CloudWorkspaceController({ initial: initial(), storage, getLocal: () => current, setLocal: next => { current = clone(next); return false; }, canWrite: () => true, fetcher: transport(env) });
  await controller.sync();
  equal(controller.state.status, 'offline', 'Failed local merge persistence is not called a saved sync');
  equal(JSON.parse(storage.getItem(CLOUD_BASE_KEY)), base, 'Failed local merge leaves the old recovery base intact');
  equal((await read(env)).revision, 2, 'Failed local merge does not create a cloud revision');
  controller.stop();
}));

await test('Cloud reset cannot erase a valid browser workspace', () => withDatabase(async env => {
  const data = withNote('event-a', 'recover me');
  const remembered = { revision: 8, data, updatedAt: '2026-11-02T12:00:00.000Z', durable: true };
  const a = client(env, data, { base: remembered });
  await a.controller.sync();
  equal(a.local, data, 'A durable empty remote is not evidence of deleting local notes');
  equal((await read(env)).data, data, 'Valid browser copy migrates back into empty cloud storage');
  equal(a.controller.state.status, 'saved', 'Recovered copy receives a durable acknowledgement');
  a.controller.stop();
}));

await test('Offline GET/PUT retains browser data and resumes without loss', () => withDatabase(async env => {
  const base = (await save(env, 0, withNote('event-a', 'server'))).body;
  const data = withNote('event-a', 'offline edit');
  let mode = 'get', puts = 0;
  const native = transport(env);
  const fetcher = async (url, init) => {
    if (mode === 'get' && !init?.method) throw Error('offline read');
    if (mode === 'put' && init?.method === 'PUT') { puts++; throw Error('offline write'); }
    return native(url, init);
  };
  const a = client(env, data, { base, fetcher });
  await a.controller.sync();
  equal(a.controller.state.status, 'offline', 'GET failure is visible'); equal(a.local, data, 'GET failure preserves local record');
  mode = 'put'; await a.controller.sync();
  equal(puts, 1, 'PUT failure attempted once, without retry storm');
  equal(a.controller.state.status, 'offline', 'PUT failure is visible'); equal(a.local, data, 'PUT failure preserves local record');
  equal((await read(env)).data, base.data, 'Failed PUT leaves SQL state intact');
  mode = 'online'; await a.controller.sync();
  equal(a.controller.state.status, 'saved', 'Retry resumes after network restoration'); equal((await read(env)).data, data, 'Offline edit eventually persists');
  a.controller.stop();
}));

await test('Editing while a PUT is in flight ultimately saves the newest text', () => withDatabase(async env => {
  let entered, release, puts = 0;
  const enteredPut = new Promise(resolve => { entered = resolve; });
  const continuePut = new Promise(resolve => { release = resolve; });
  const native = transport(env);
  const fetcher = async (url, init) => {
    if (init?.method === 'PUT' && ++puts === 1) { entered(); await continuePut; }
    return native(url, init);
  };
  const a = client(env, withNote('event-a', 'text before request'), { fetcher });
  const inFlight = a.controller.sync();
  await enteredPut;
  a.local = withNote('event-a', 'text typed during request');
  await a.controller.sync();
  equal(puts, 1, 'Busy sync does not start a duplicate PUT');
  release(); await inFlight;
  await settle(async () => (await read(env)).data?.records['event-a']?.note === 'text typed during request' && a.controller.state.status === 'saved', 'newest in-flight edit');
  equal(puts, 2, 'A follow-up sync saves the late edit exactly once');
  equal(a.local.records['event-a'].note, 'text typed during request', 'Older response cannot replace newer local typing');
  equal(JSON.parse(a.storage.getItem(CLOUD_BASE_KEY)).data, a.local, 'Remembered base acknowledges the newest data');
  equal((await read(env)).revision, 2, 'Two distinct accepted edits have two revisions');
  a.controller.stop();
}));

await test('Invalid cloud snapshots and local write protection never replace local content', () => withDatabase(async env => {
  const data = withNote('event-a', 'protected browser note');
  const invalid = client(env, data, { fetcher: async () => Response.json({ revision: 1, durable: true, updatedAt: null, data: { version: 99 } }) });
  await invalid.controller.sync();
  equal(invalid.controller.state.status, 'offline', 'Invalid remote shape is rejected'); equal(invalid.local, data, 'Invalid remote cannot replace local record');
  let requests = 0;
  const blocked = client(env, data, { fetcher: async () => { requests++; throw Error('Must not be called'); } });
  blocked.setWritable(false); await blocked.controller.sync();
  equal(requests, 0, 'Corrupt/recovery-blocked browser storage pauses cloud writes too'); equal(blocked.local, data, 'Blocked data stays intact');
  equal(validCloudSnapshot({ revision: 0, data: null, updatedAt: null, durable: false }), false, 'Memory fallback cannot be a durable base');
  equal(validCloudSnapshot({ revision: -1, data: initial(), updatedAt: null, durable: true }), false, 'Invalid revisions rejected');
  invalid.controller.stop(); blocked.controller.stop();
}));

console.log(`Cloud workspace: ${checks} assertions, ${failures} failed suites. Actual SQLite executed production SQL; no production endpoints were called.`);
if (failures) process.exitCode = 1;
