import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {createCatalystScanner} from '../server/catalyst-scan.mjs';

const database = new DatabaseSync(':memory:');
database.exec(await readFile(new URL('../drizzle/0002_catalyst_scanner.sql', import.meta.url), 'utf-8'));
const env = {DB:{prepare(sql) {
  const stmt = database.prepare(sql);
  return {
    all: async () => ({results:stmt.all()}),
    bind(...args) {return {run:async () => stmt.run(...args)};},
  };
}}};
const feed = {id:'fixture',name:'Fixture',url:'https://www.govinfo.gov/'};
const hearing = {id:'test-hearing',kind:'hearing',title:'Test hearing',summary:'Evidence',watch:'Read update',
  date:'2026-12-17',time:'09:00',stars:5,state:'scheduled',status:'Scheduled',tickers:['NVDA'],sources:[feed]};
const bill = {...hearing,id:'test-bill',kind:'bill',state:'watch',date:'2026-12-10',summary:'Verified December 10 action'};
const baseline = {events:[hearing,bill],verifiedAt:'2026-12-11T00:00:00Z'};
let response = [];
const scanner = createCatalystScanner([feed], async () => {
  if (response instanceof Error) throw response;
  return response;
}, baseline);

const get = () => scanner.read(env);
const at = minute => ({force:true,now:new Date(`2026-12-11T01:${minute}:00Z`)});
assert.equal((await get()).sources[0].status,'never');
assert.equal((await get()).durable,true);
response = [{...hearing,time:'10:00'}, {...bill,date:'2026-12-09',summary:'Stale adapter action'}];
const moved = await scanner.refresh(env,at('05'));
assert.equal(moved.events.find(e=>e.id===bill.id).summary,bill.summary);
assert.equal(moved.changes.length,1);
assert.equal(moved.changes[0].kind,'rescheduled');
assert.equal(moved.changes[0].newTime,'10:00');
response = new Error('HTTP 403');
const failed = await scanner.refresh(env,at('10'));
assert.equal(failed.sources[0].status,'error');
assert.equal(failed.sources[0].lastSuccessAt,moved.sources[0].lastSuccessAt);
assert.deepEqual(failed.events,moved.events);
response = [];
assert.deepEqual((await scanner.refresh(env,at('15'))).events,moved.events);
response = [{...hearing,state:'cancelled',status:'Cancelled'}];
const cancelled = await scanner.refresh(env,at('20'));
assert.equal(cancelled.changes[0].kind,'cancelled');
assert.equal(cancelled.events.find(e=>e.id===hearing.id).state,'cancelled');
assert.equal((await scanner.handle(new Request('https://fixture.test/api/catalysts/refresh',{method:'POST'}),env)).status,403);
database.close();
console.log('Catalyst storage: D1 SQL, same-day time changes, independent failures, source omissions and cancellation verified.');
