import assert from 'node:assert/strict';
import periodic from '../.test-build/lib/periodic-events.js';
import calendar from '../.test-build/lib/calendar.js';

const { generatePeriodicEvents, PERIODIC_GROUPS, PERIODIC_COVERAGE } = periodic;
let checks = 0;
const equal = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };
const events = generatePeriodicEvents(2026);
const dates = (year, rule) => generatePeriodicEvents(year).filter(event => event.ruleId === rule).map(event => event.date);
const byId = (rule, date) => generatePeriodicEvents(Number(date.slice(0, 4))).find(event => event.ruleId === rule && event.date === date);

equal(dates(2026, 'periodic-gdp'), ['2026-11-25', '2026-12-23'], 'BEA remaining 2026 GDP estimates use the published dates');
equal(dates(2026, 'periodic-pce'), ['2026-11-25', '2026-12-23'], 'BEA remaining 2026 PCE releases use the published dates');
equal(dates(2027, 'periodic-gdp'), [], 'Unpublished BEA 2027 schedule is not extrapolated');
equal(dates(2027, 'periodic-pce'), [], 'Missing PCE schedule stays missing');
equal(dates(2026, 'periodic-ppi'), ['2026-11-13', '2026-12-15'], 'PPI dates are distinct from CPI/NFP');
equal(dates(2027, 'periodic-ppi'), ['2027-01-14', '2027-02-12', '2027-03-12', '2027-04-14', '2027-05-13', '2027-06-11', '2027-07-15', '2027-08-10', '2027-09-10', '2027-10-15', '2027-11-12', '2027-12-15'], 'All twelve BLS 2027 PPI dates match the current official table');
equal(dates(2027, 'periodic-retail'), ['2027-01-15', '2027-02-17', '2027-03-16', '2027-04-16', '2027-05-14', '2027-06-16', '2027-07-16', '2027-08-16', '2027-09-16', '2027-10-15', '2027-11-16', '2027-12-15'], 'Census 2027 retail first estimates match the official table');
equal(byId('periodic-retail', '2027-01-15').subtitle.includes('2026年12月'), true, 'January release references the previous December');
equal(dates(2026, 'periodic-fomc-minutes'), ['2026-11-18', '2026-12-30'], 'Minutes are dated from Fed monthly calendars');
equal(byId('periodic-fomc-minutes', '2026-12-30').source.url, 'https://www.federalreserve.gov/newsevents/2026-december.htm', 'December minutes cite the actual December calendar');
equal(byId('periodic-fomc-minutes', '2026-12-30').time, '14:00', 'Minutes time is 14:00 ET');
equal(dates(2027, 'periodic-fomc-minutes'), [], 'No 21-day fabricated official minutes schedule');
equal(dates(2026, 'periodic-ism-manufacturing'), ['2026-11-02', '2026-12-01'], 'ISM manufacturing uses exact published schedule');
equal(dates(2026, 'periodic-ism-services'), ['2026-11-04', '2026-12-03'], 'ISM services uses exact published schedule');
equal(dates(2027, 'periodic-ism-services'), [], 'ISM 2027 schedule is not inferred from NYSE sessions');
equal(dates(2027, 'periodic-msci-review'), ['2027-02-09', '2027-03-01', '2027-05-10', '2027-05-28', '2027-08-12', '2027-09-01', '2027-11-11', '2027-12-01'], 'MSCI announcement and effective dates remain distinct');
equal(byId('periodic-msci-review', '2027-05-28').subtitle.includes('2027-05-27'), true, 'MSCI execution observation is shown separately from effective date');
equal(byId('periodic-msci-review', '2026-11-11').time, undefined, 'No unsupported MSCI announcement time');
equal(dates(2026, 'periodic-early-close'), ['2026-11-27', '2026-12-24'], 'NYSE 2026 half days match the published calendar');
equal(dates(2027, 'periodic-early-close'), ['2027-11-26'], 'Christmas Eve 2027 is a holiday, not an early close');
equal(dates(2028, 'periodic-early-close'), ['2028-07-03', '2028-11-24'], 'NYSE 2028 half days include July 3');
equal(dates(2026, 'periodic-fed-credit'), ['2026-11-02', '2026-12-17'], 'SLOOS and SCOOS retain their individual official dates');
equal(new Set([...events, ...generatePeriodicEvents(2027), ...generatePeriodicEvents(2028)].map(event => event.id)).size, events.length + generatePeriodicEvents(2027).length + generatePeriodicEvents(2028).length, 'Release ids do not collide across groups or years');
equal(generatePeriodicEvents(2029), [], 'An uncovered year returns no invented official events');
equal(PERIODIC_GROUPS.length, 11, 'Eleven source-backed event families are exposed to the UI');
equal(PERIODIC_COVERAGE.gaps.length > 0, true, 'Coverage gaps are explicitly inspectable');

for (const year of [2026, 2027, 2028]) for (const event of generatePeriodicEvents(year)) {
  equal(event.certainty, 'official', `${event.id}: date is supported by a specific official schedule`);
  equal(event.source.verifiedAt, '2026-11-01', `${event.id}: snapshot cutoff is explicit`);
  equal(event.stages.before.end < event.stages.during.start, true, `${event.id}: before and during do not overlap`);
  equal(event.stages.after.start > event.stages.during.end, true, `${event.id}: after and during do not overlap`);
  equal(event.stages.after.checks.some(check => check.includes('失效边界')), true, `${event.id}: interpretation has an invalidation boundary`);
  for (const stage of [event.stages.before, event.stages.after]) {
    equal(calendar.getMarketSession(stage.start).isTradingDay && calendar.getMarketSession(stage.end).isTradingDay, true, `${event.id}: observation endpoints use market sessions`);
  }
}
equal(generatePeriodicEvents(2026)[0].date, '2026-11-02', 'Snapshot does not backfill unverified history');
const edited = generatePeriodicEvents(2026); edited[0].stages.before.checks.push('mutated');
equal(generatePeriodicEvents(2026)[0].stages.before.checks.includes('mutated'), false, 'Returned stages do not share mutable definition arrays');
console.log(`periodic-events: ${checks} checks passed`);
