import assert from 'node:assert/strict';
import engine from '../.test-build/lib/calendar.js';

const { addTradingDays, generateCalendar, getEventPhase, getMarketSession, eventDateTime, dateInTimeZone, tradingDayDistance } = engine;
let checks = 0;
function equal(actual, expected, label) { assert.deepEqual(actual, expected, label); checks++; }
const event = (year, id) => {
  const result = generateCalendar(year).find(item => item.id === id);
  assert.ok(result, `Missing event ${id}`); checks++; return result;
};

equal(getMarketSession('2026-11-26').isTradingDay, false, 'Thanksgiving closed');
equal(getMarketSession('2026-11-27').closeTime, '13:00', 'Black Friday early close');
equal(getMarketSession('2026-12-24').earlyClose, true, 'Christmas Eve early close');
equal(getMarketSession('2026-07-02').earlyClose, false, 'No invented early close July 2');
equal(getMarketSession('2026-07-03').isTradingDay, false, 'Observed July 4 closed');
equal(getMarketSession('2027-12-31').isTradingDay, true, 'Saturday New Year does not close Dec 31');
equal(getMarketSession('2028-01-01').isTradingDay, false, 'Saturday itself closed');
equal(getMarketSession('2028-01-03').isTradingDay, true, 'No invented NYSE Monday New Year holiday');
equal(getMarketSession('2025-07-03').closeTime, '13:00', 'NYSE 2025 July 3 early close');
equal(getMarketSession('2027-12-23').closeTime, '16:00', 'No early close Dec 23 before observed Christmas');
equal(getMarketSession('2027-12-23').earlyClose, false, 'NYSE 2027 Dec 23 full day');
equal(getMarketSession('2027-12-24').isTradingDay, false, 'NYSE 2027 observed Christmas');
equal(getMarketSession('2028-07-03').closeTime, '13:00', 'NYSE 2028 July 3 early close');
equal(getMarketSession('2025-01-09').isTradingDay, false, 'Carter extraordinary closure');
equal(addTradingDays('2025-01-08', 1), '2025-01-10', 'Skip Carter closure');
equal(addTradingDays('2026-04-02', 1), '2026-04-06', 'Skip Good Friday + weekend');
equal(addTradingDays('2026-06-18', 1), '2026-06-22', 'Skip Juneteenth + weekend');
equal(addTradingDays('2026-11-25', 2), '2026-11-30', 'Early close still counts as a session');
equal(addTradingDays('2026-01-02', -1), '2025-12-31', 'Cross-year New Year holiday');
equal(tradingDayDistance('2026-11-25', '2026-11-30'), 2, 'Trading distance excludes holiday');

equal(event(2026, 'triple-witching-2026-06-18').date, '2026-06-18', 'June OpEx moves before Juneteenth');
equal(event(2026, 'vix-expiration-2026-05-19').date, '2026-05-19', 'VIX Tuesday due to NEXT month holiday');
equal(event(2025, 'vix-expiration-2025-03-18').date, '2025-03-18', 'VIX Tuesday due to NEXT month Good Friday');
equal(event(2026, 'vix-expiration-2026-11-18').date, '2026-11-18', 'Normal VIX settlement');
const opex = event(2026, 'monthly-opex-2026-11-20');
equal(opex.stages.before.start, '2026-11-16', 'OpEx before uses sessions');
equal(opex.stages.after.end, '2026-11-25', 'OpEx after uses sessions');
equal(getEventPhase(opex, '2026-11-19'), 'before', 'T-minus phase');
equal(getEventPhase(opex, '2026-11-20'), 'during', 'T-zero phase');
equal(getEventPhase(opex, '2026-11-23'), 'after', 'T-plus phase');
equal(getEventPhase(opex, '2026-11-30'), 'inactive', 'Expired phase');
const taxWindow = event(2026, 'fund-tax-window-2026-10-30');
equal(getEventPhase(taxWindow, '2026-10-26'), 'during', 'Multi-day T0 before final anchor');
equal(getEventPhase(taxWindow, '2026-10-24'), 'during', 'Observation includes weekend in range');
equal(getMarketSession('2026-10-24').isTradingDay, false, 'Weekend phase never implies trading');
equal(getEventPhase(taxWindow, '2026-11-01'), 'inactive', 'After stage starts on next trading endpoint');
equal(getEventPhase(taxWindow, '2026-11-02'), 'after', 'Post-tax stage starts next trading day');

// Exact published NYSE calendars, independent of the calculation implementation.
for (const [year, holidays, early] of [
  [2026, ['01-01','01-19','02-16','04-03','05-25','06-19','07-03','09-07','11-26','12-25'], ['11-27','12-24']],
  [2027, ['01-01','01-18','02-15','03-26','05-31','06-18','07-05','09-06','11-25','12-24'], ['11-26']],
  [2028, ['01-17','02-21','04-14','05-29','06-19','07-04','09-04','11-23','12-25'], ['07-03','11-24']],
]) {
  const actualClosed = [], actualEarly = [];
  for (let d = `${year}-01-01`; d < `${year + 1}-01-01`; d = engine.addCalendarDays(d, 1)) {
    const weekday = new Date(`${d}T12:00:00Z`).getUTCDay();
    const session = getMarketSession(d);
    if (weekday !== 0 && weekday !== 6 && !session.isTradingDay) actualClosed.push(d.slice(5));
    if (session.earlyClose) actualEarly.push(d.slice(5));
  }
  equal(actualClosed, [...holidays], `Exact NYSE ${year} weekday closure list`);
  equal(actualEarly, [...early], `Exact NYSE ${year} early-close list`);
}

const seasonal = event(2026, 'seasonal-seven-2026');
equal(seasonal.stages.during.start, '2026-12-24', 'Last five year-end sessions skip Christmas');
equal(seasonal.stages.during.end, '2027-01-05', 'First two sessions next year');
equal(getEventPhase(event(2027, 'seasonal-seven-2026'), '2027-01-04'), 'during', 'Prior-year window carried into January');
equal(event(2026, 'russell-2026-12-11').certainty, 'official', 'December semiannual official');
equal(event(2026, 'russell-2026-11-27').time, '13:00', 'Russell update uses early close anchor');
equal(event(2026, 'cpi-2026-11-10').time, '08:30', 'CPI verified November date');
equal(event(2026, 'nfp-2026-11-06').date, '2026-11-06', 'Payroll verified November date');
equal(generateCalendar(2026).filter(item=>item.id.startsWith('fomc-') && item.date.startsWith('2026-11')).length, 0, 'No invented November FOMC');
equal(generateCalendar(2028).filter(item=>item.id.startsWith('fomc-')).length, 0, 'No extrapolated FOMC');
equal(event(2026, 'corporate-tax-2026-12-15').certainty, 'official', 'IRS corporate deadline is separately verified');

equal(eventDateTime('2026-07-01', '09:30').toISOString(), '2026-07-01T13:30:00.000Z', 'ET summer daylight offset');
equal(eventDateTime('2026-11-03', '09:30').toISOString(), '2026-11-03T14:30:00.000Z', 'ET winter standard offset');
equal(dateInTimeZone(eventDateTime('2026-11-03', '16:00'), 'Asia/Shanghai'), '2026-11-04', 'Beijing crosses midnight');
for (let year = 2025; year <= 2030; year++) {
  const events = generateCalendar(year);
  equal(new Set(events.map(item=>item.id)).size, events.length, `Unique event IDs ${year}`);
  for (const item of events) {
    assert.ok(item.stages.before.end < item.stages.during.start, `Before boundary ${item.id}`);
    assert.ok(item.stages.after.start > item.stages.during.end, `After boundary ${item.id}`);
    assert.ok(item.stages.before.start <= item.stages.before.end, `Ordered before ${item.id}`);
    assert.ok(item.stages.after.start <= item.stages.after.end, `Ordered after ${item.id}`);
    assert.ok(item.source.verifiedAt, `Source metadata ${item.id}`);
    checks += 5;
  }
}
console.log(`PASS ${checks} calendar assertions: holidays, half days, VIX holiday exception, phases, year boundary, official dates, DST, coverage.`);

