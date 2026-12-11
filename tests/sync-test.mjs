import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseBLSCalendar,parseFedCalendar,parseTreasuryCalendar,refreshCalendar,readCalendarSnapshot,handleCalendarRequest,diffEvents} from '../server/sync.mjs';
import clientSync from '../.test-build/lib/official-sync.js';
import calendar from '../.test-build/lib/calendar.js';
const fedHTML=readFileSync(new URL('./fixtures/fed-calendar-fragment.html',import.meta.url),'utf8');
const treasuryHTML=readFileSync(new URL('./fixtures/treasury-calendar-fragment.html',import.meta.url),'utf8');
const now='2026-11-01T12:00:00.000Z';
let checks=0;const equal=(a,b,label)=>{assert.deepEqual(a,b,label);checks++;};const throws=(fn,label)=>{assert.throws(fn,undefined,label);checks++;};
const fed=parseFedCalendar(fedHTML,now),treasury=parseTreasuryCalendar(treasuryHTML,now);
equal(fed.length,16,'Official Fed fragments include exactly 8 meetings in each year');
equal(fed.find(e=>e.id==='fed-fomc-2027-01')?.date,'2027-01-27','2027 Jan official date');
equal(fed.find(e=>e.id==='fed-fomc-2026-08')?.date,'2026-12-09','2026 December official date');
equal(treasury.find(e=>e.id==='treasury-borrowing-2026-Q4')?.date,'2026-11-02','Treasury next borrowing date from explicit paragraph');
equal(treasury.find(e=>e.id==='treasury-qra-2026-Q4')?.date,'2026-11-04','Treasury next refunding date from explicit paragraph');
equal(treasury.find(e=>e.id==='treasury-qra-2026-Q4')?.time,undefined,'Next paragraph does not separately promise a publication time');
// Representative standard iCalendar input. Dates/reference periods are verified
// against BLS November 2026 calendar; it is NOT a captured live BLS response.
const bls=`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:bls-cpi-oct-2026\r\nDTSTART:20261110T133000Z\r\nSUMMARY:Consumer Price Index for October 2026\r\nDESCRIPTION:Published by BLS\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:bls-emp-oct-2026\r\nDTSTART;TZID=America/New_York:20261106T083000\r\nSUMMARY:Employment Situation for October\r\n 2026\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:other\r\nDTSTART:20261110T133000Z\r\nSUMMARY:Real Earnings for October 2026\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
const parsed=parseBLSCalendar(bls,now);
equal(parsed.length,2,'Only CPI and national employment selected');
equal(parsed[0].date,'2026-11-06','Unfolded employment description');
equal(parsed.find(e=>e.kind==='cpi')?.time,'08:30','UTC converted to NY standard time');
equal(parsed.find(e=>e.kind==='cpi')?.id,'bls-cpi-2026-10','Reference period is stable identity');
equal(parseBLSCalendar(bls.replace('20261110T133000Z','20261112T133000Z'),now).find(e=>e.kind==='cpi')?.id,'bls-cpi-2026-10','Rescheduling does not change identity');
throws(()=>parseBLSCalendar('<html>Access denied</html>',now),'Block page rejected');
throws(()=>parseFedCalendar('<h4>2026 FOMC Meetings</h4>',now),'Truncated annual table rejected');
throws(()=>parseTreasuryCalendar('<p>Last updated November 4, 2026</p>',now),'Page-update date not mistaken for announcement date');
equal(diffEvents(parsed,[],now).length,0,'Rolling feed omissions are not cancellations');
equal(diffEvents(parsed,parsed.map(e=>e.kind==='cpi'?{...e,date:'2026-11-12'}:e),now)[0].kind,'rescheduled','Date-change detection');
equal(diffEvents(parsed,parsed.map(e=>e.kind==='cpi'?{...e,status:'cancelled'}:e),now)[0].kind,'cancelled','Only explicit cancelled status produces cancellation');
class MemoryD1{
 rows=new Map();
 prepare(sql){const self=this;return{all:async()=>({results:[...self.rows].map(([source,payload])=>({source,payload}))}),bind(...values){return{run:async()=>{assert.ok(sql.startsWith('INSERT INTO icmf_source_snapshots'),'Request must not create a schema');self.rows.set(values[0],values[1]);return{success:true};}};}};}
}
const env={DB:new MemoryD1()},fetcher=async url=>new Response(url.includes('bls.gov')?bls:url.includes('federalreserve')?fedHTML:treasuryHTML,{status:200});
const initial=await refreshCalendar(env,{now,fetcher,force:true});
equal(initial.sources.map(s=>s.status),['ok','ok','ok'],'Independent sources succeed');
equal(initial.durable,true,'D1 backed snapshot reports durability');
const revisedBLS=bls.replace('20261110T133000Z','20261112T133000Z');
const revised=await refreshCalendar(env,{now:'2026-11-01T12:01:00.000Z',fetcher:async url=>new Response(url.includes('bls.gov')?revisedBLS:url.includes('federalreserve')?fedHTML:treasuryHTML),force:true});
equal(revised.events.find(e=>e.kind==='cpi')?.previousDate,'2026-11-10','Previous date retained');
equal(revised.changes.filter(c=>c.kind==='rescheduled').length,1,'Change log saved once');
const failed=await refreshCalendar(env,{now:'2026-11-01T12:02:00.000Z',fetcher:async url=>url.includes('bls.gov')?new Response('Denied',{status:403}):new Response(url.includes('federalreserve')?fedHTML:treasuryHTML),force:true});
equal(failed.sources.find(s=>s.id==='bls')?.status,'error','403 is visible source error');
equal(failed.events.find(e=>e.kind==='cpi')?.date,'2026-11-12','403 preserves previous successful event');
equal(failed.sources.find(s=>s.id==='bls')?.lastSuccessAt,'2026-11-01T12:01:00.000Z','Error does not pretend to be fresh data');
equal((await readCalendarSnapshot(env)).events.length,initial.events.length,'Persisted readback retains all known events');
equal((await handleCalendarRequest(new Request('https://calendar.test/api/calendar/refresh',{method:'POST',headers:{origin:'https://evil.test'}}),env)).status,403,'Foreign-origin mutation rejected');
equal((await handleCalendarRequest(new Request('https://calendar.test/api/calendar/scheduled-refresh',{method:'POST',headers:{origin:'https://evil.test'}}),env)).status,403,'Foreign-origin scheduled mutation rejected');
equal((await handleCalendarRequest(new Request('https://calendar.test/api/calendar/scheduled-refresh',{method:'POST'}),{...env,ICMF_PUBLIC_SITE:'true'})).status,403,'Public deployment rejects origin-less scheduler writes');
equal((await handleCalendarRequest(new Request('https://calendar.test/api/health'),env)).status,200,'Health supports read-only verification');
equal((await handleCalendarRequest(new Request('https://calendar.test/unrelated'),env)),null,'Static router can handle unrelated paths');
const baseline=calendar.generateCalendar(2026);
const merged=clientSync.mergeOfficialEvents({...initial,events:fed},baseline);
for(const provider of fed.filter(e=>e.date.startsWith('2026'))){equal(merged.find(e=>e.providerEventId===provider.id)?.id,`fomc-${provider.date}`,'Each reviewed FOMC event retains its note identity');}
const crossed={...fed.find(e=>e.id==='fed-fomc-2026-08'),date:'2027-01-03',referencePeriod:'2027-01',previousDate:'2026-12-28'};
equal(clientSync.mergeOfficialEvents({...initial,events:[crossed]},baseline).find(e=>e.providerEventId===crossed.id)?.id,'fomc-2026-12-09','Repeated cross-month reschedule retains original note identity');
equal(merged.some(e=>e.id==='cpi-2026-11-10'),true,'A failed/missing source never erases reviewed baseline');
console.log(`Official schedule sync: ${checks} checks passed (parsers, explicit dates, revision, error preservation, D1 readback, origin checks).`);
