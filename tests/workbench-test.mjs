import assert from 'node:assert/strict';
import engine from '../.test-build/lib/calendar.js';
import workbench from '../.test-build/lib/workbench.js';

const { eventDateTime, inspectEventTime, formatEventTime, generateCalendar } = engine;
const { phaseWindows, intersectsEvent, getAssetRelation, eventsToICS, deriveReminders } = workbench;
let checks = 0;
const equal = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };
const throws = (action, message) => { assert.throws(action, RangeError, message); checks++; };

// Independent UTC instants on both sides of the actual New York DST transitions.
equal(eventDateTime('2026-03-08', '01:30').toISOString(), '2026-03-08T06:30:00.000Z', 'Pre-gap 01:30 retains standard-time offset');
equal(eventDateTime('2026-03-08', '03:30').toISOString(), '2026-03-08T07:30:00.000Z', 'Post-gap 03:30 uses daylight time');
throws(() => eventDateTime('2026-03-08', '02:30'), 'Spring gap has no UTC instant');
equal(eventDateTime('2026-11-01', '00:30').toISOString(), '2026-11-01T04:30:00.000Z', 'Pre-fold 00:30 uses daylight time');
equal(eventDateTime('2026-11-01', '02:30').toISOString(), '2026-11-01T07:30:00.000Z', 'Post-fold 02:30 uses standard time');
const repeated = inspectEventTime('2026-11-01', '01:30');
equal(repeated.instant.toISOString(), '2026-11-01T05:30:00.000Z', 'Repeated time deliberately selects first occurrence');
equal(repeated.ambiguous, true, 'Repeated time exposes ambiguity');
equal(typeof repeated.message, 'string', 'Repeated time has a user-facing explanation');
equal(inspectEventTime('2026-11-02', '01:30').ambiguous, false, 'Ordinary date is unambiguous');
equal(formatEventTime('2026-03-08', '01:30'), '03/08 01:30 ET', 'Corrected instant round-trips on spring transition');
equal(formatEventTime('2026-03-08', '02:30'), '时间待修正（美东时刻无效）', 'Legacy invalid wall time stays readable instead of crashing the UI');
equal(eventDateTime('2028-02-29', '00:00').toISOString(), '2028-02-29T05:00:00.000Z', 'Leap day is supported');
for (const [date, time] of [['2026-02-29','01:30'],['2026-04-31','01:30'],['2026-13-01','01:30'],['2026-11-01','24:00'],['2026-11-01','1:30'],['2026-11-01','09:60'],['bad','09:30']]) throws(() => eventDateTime(date,time), `Reject invalid wall-clock ${date} ${time}`);

const events = generateCalendar(2026);
const update = events.find(event => event.id === 'russell-2026-12-04');
assert.ok(update); checks++;
equal(update.stages.before.start, '2026-11-27', 'Fixture crosses month boundary');
equal(intersectsEvent(update, '2026-11-01', '2026-11-30'), true, 'December event intersects November through advance window');
const november = phaseWindows(update, '2026-11-01', '2026-11-30');
equal(november.map(window => [window.phase,window.start,window.end]), [['before','2026-11-27','2026-11-30']], 'Visible range is clipped at month end');
equal([november[0].windowStart,november[0].windowEnd], ['2026-11-27','2026-12-03'], 'Original endpoints remain available');
equal(intersectsEvent(update, '2026-11-26', '2026-11-26'), false, 'No false overlap on preceding holiday');
equal(intersectsEvent(update, '2026-11-27', '2026-11-27'), true, 'Inclusive start boundary');
equal(intersectsEvent(update, '2026-12-09', '2026-12-09'), true, 'Inclusive after-end boundary');
equal(intersectsEvent(update, '2026-12-10', '2026-12-10'), false, 'No false overlap after final phase');
throws(() => phaseWindows(update,'2026-12-04','2026-11-27'), 'Reject reversed range');
throws(() => phaseWindows(update,'2026-02-29','2026-03-01'), 'Reject invalid range date');

const cpi = events.find(event => event.id === 'cpi-2026-11-10');
const opex = events.find(event => event.id === 'monthly-opex-2026-11-20');
const corporate = {...cpi,id:'earnings-META-2026-11',category:'corporate',symbols:['META']};
const custom = {...corporate,id:'custom-research',category:'custom',certainty:'user',symbols:['META','QQQ']};
equal(getAssetRelation(cpi,'QQQ'), 'broad', 'Macro benchmark tag is broad, never direct exposure');
equal(getAssetRelation(cpi,'META'), 'broad', 'Company can be relevant through macro transmission');
equal(getAssetRelation(opex,'META'), 'broad', 'Broad expiration is not a company-specific event');
equal(getAssetRelation(update,'IWM'), 'broad', 'Index reconstruction tag is broad transmission');
equal(getAssetRelation(corporate,'meta'), 'direct', 'Explicit company relation is case-insensitive');
equal(getAssetRelation(corporate,'QQQ'), 'none', 'No invented index membership mapping');
equal(getAssetRelation(custom,'QQQ'), 'direct', 'Explicit user binding is direct research association');
equal(getAssetRelation(custom,'SPY'), 'none', 'Custom unrelated asset excluded');
equal(getAssetRelation(cpi,'  '), 'none', 'Empty asset is never a match');

// Parse logical properties independently of the writer. Continuation folding is
// unfolded first, as actual iCalendar consumers do; VEVENT/VALARM scopes remain.
function readComponents(text) {
  const unfolded = text.replace(/\r\n[ \t]/g,'');
  const found = [];
  let current = null, alarm = false;
  for (const line of unfolded.split('\r\n')) {
    if (line === 'BEGIN:VEVENT') current = {fields:{},alarms:[]};
    else if (line === 'END:VEVENT') {found.push(current);current=null;}
    else if (line === 'BEGIN:VALARM') {alarm=true;current.alarms.push({});}
    else if (line === 'END:VALARM') alarm=false;
    else if (current) {const separator=line.indexOf(':');if(separator>=0)(alarm?current.alarms.at(-1):current.fields)[line.slice(0,separator)]=line.slice(separator+1);}
  }
  return found;
}
const stages = eventsToICS([update],{start:'2026-11-01',end:'2026-11-30',mode:'stages',alarmMinutes:60});
const stageComponents = readComponents(stages);
equal(stageComponents.length,1,'November export contains December preparation node');
equal(stageComponents[0].fields['DTSTART;VALUE=DATE'],'20261127','Export keeps original preparation start');
equal(stageComponents[0].fields['DTEND;VALUE=DATE'],'20261204','All-day end is exclusive');
equal(stageComponents[0].alarms[0].TRIGGER,'-PT60M','Requested alarm is emitted');
equal(stageComponents[0].fields.SUMMARY,'T−N 提前观察 · 罗素重构名单更新','Phase label survives Unicode folding');
equal(readComponents(eventsToICS([update],{start:'2026-11-01',end:'2026-11-30',mode:'anchors'})).length,0,'Anchor-only mode excludes December T0');
equal(readComponents(eventsToICS([update,update],{start:'2026-11-01',end:'2026-12-31',mode:'all'})).length,3,'All mode deduplicates input and single-day T0');
const timed = readComponents(eventsToICS([cpi],{start:'2026-11-01',end:'2026-11-30',mode:'anchors'}));
equal(timed[0].fields.DTSTART,'20261110T133000Z','Timed anchor is UTC with winter offset');
equal(timed[0].alarms.length,0,'No notification alarm without opt-in');
const daylightCustom = {...custom,date:'2026-03-08',time:'01:30',title:'含中文、逗号,分号;和换行\n的事件'.repeat(12)};
const unicode = eventsToICS([daylightCustom],{start:'2026-03-01',end:'2026-03-31',mode:'anchors',alarmMinutes:0});
equal(readComponents(unicode)[0].fields.DTSTART,'20260308T063000Z','ICS uses corrected pre-DST instant');
equal(readComponents(unicode)[0].alarms[0].TRIGGER,'PT0M','At-start alarm is valid');
equal(readComponents(unicode)[0].fields.SUMMARY.includes('\\,'),true,'Comma is escaped');
equal(readComponents(unicode)[0].fields.SUMMARY.includes('\\;'),true,'Semicolon is escaped');
equal(readComponents(unicode)[0].fields.SUMMARY.includes('\\n'),true,'Line breaks are escaped');
equal(unicode.endsWith('END:VCALENDAR\r\n'),true,'Calendar has CRLF-terminated closing component');
equal(unicode.split('\r\n').every(line=>Buffer.byteLength(line,'utf8')<=75),true,'Every physical line is at most 75 UTF-8 octets');
const stableA=readComponents(eventsToICS([cpi],{start:'2026-11-01',end:'2026-11-30',mode:'all'})).map(component=>component.fields.UID);
const stableB=readComponents(eventsToICS([cpi],{start:'2026-11-01',end:'2026-11-30',mode:'all'})).map(component=>component.fields.UID);
equal(stableA,stableB,'Export UIDs remain stable');
throws(()=>eventsToICS([cpi],{start:'2026-11-01',end:'2026-11-30',mode:'stages',alarmMinutes:-1}),'Negative alarm rejected');
throws(()=>eventsToICS([cpi],{start:'2026-11-01',end:'2026-11-30',mode:'stages',alarmMinutes:0.5}),'Fractional alarm rejected');

const advance = deriveReminders([update,update],'2026-11-27',{lookbackDays:0});
equal(advance.length,1,'Phase starts on early-close trading day and duplicate events collapse');
equal(advance[0].kind,'stage','Advance reminder is a stage node');
equal(advance[0].phase,'before','Advance reminder retains phase');
equal(advance[0].triggerDate,'2026-11-27','Phase trigger date is fixed');
equal(advance[0].description.includes('不代表盘面条件已触发'),true,'Reminder does not claim a market trigger');
equal(deriveReminders([update],'2026-11-30',{lookbackDays:3})[0].id,advance[0].id,'Missed-node catch-up retains deduplication ID');
equal(deriveReminders([update],'2026-12-01',{lookbackDays:3}).length,0,'Old nodes do not repeat indefinitely');
equal(deriveReminders([update],'2026-12-03',{lookbackDays:0}).some(item=>item.kind==='event-soon'),true,'One trading day before T0 is a reminder');
equal(deriveReminders([update],'2026-12-10',{lookbackDays:0}).some(item=>item.kind==='review'),true,'Review begins next session after observation window');
equal(deriveReminders([update],'2026-12-10',{lookbackDays:0,reviewedIds:[update.id]}).some(item=>item.kind==='review'),false,'Already-reviewed event suppresses review reminder');
equal(deriveReminders([{...update,impact:'low'}],'2026-11-27',{lookbackDays:0}).length,0,'Low-impact reminders are opt-in');
equal(deriveReminders([{...update,impact:'low'}],'2026-11-27',{lookbackDays:0,includeLowImpact:true}).length,1,'Low-impact opt-in works');
throws(()=>deriveReminders([update],'2026-11-27',{lookbackDays:-1}),'Invalid reminder range rejected');
console.log(`PASS ${checks} workbench checks: DST, active ranges, assets, parsed ICS, reminder transitions and deduplication.`);
