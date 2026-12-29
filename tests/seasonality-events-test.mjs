import assert from 'node:assert/strict';
import seasonality from '../.test-build/lib/seasonality-events.js';
import calendar from '../.test-build/lib/calendar.js';
import updates from '../.test-build/lib/event-updates.js';

const {
  generateSeasonalityEvents,
  getNewYearDeskReturnDate,
  getSeasonalContext,
  MONTH_SEASONALITY_PROFILES,
} = seasonality;
const { resolveEventUpdate } = updates;

let checks = 0;
const equal = (actual, expected, message) => {
  assert.deepEqual(actual, expected, message);
  checks++;
};

// 1. Exact Wall Street New Year Institutional Desk Return dates
equal(
  getNewYearDeskReturnDate(2027),
  '2027-01-04',
  '2027-01-01 is Friday; primary institutional desk return is Monday 2027-01-04'
);
equal(
  getNewYearDeskReturnDate(2026),
  '2026-01-05',
  '2026-01-02 is Friday bridge session; primary full-week desk return is Monday 2026-01-05'
);
equal(
  getNewYearDeskReturnDate(2028),
  '2028-01-03',
  '2028-01-01 is Saturday; primary institutional desk return is Monday 2028-01-03'
);

// 2. Verify 2027-01-04 event details & circled 新 update marker
const events2027 = generateSeasonalityEvents(2027);
const jan4DeskReturn = events2027.find(e => e.id === 'seasonal-newyear-desk-return-2027');
assert.ok(jan4DeskReturn, '2027 New Year desk return event exists');
equal(jan4DeskReturn.date, '2027-01-04', 'Desk return event lands on 2027-01-04');
equal(jan4DeskReturn.time, '09:30', 'Desk return event opens at 09:30 ET');
equal(jan4DeskReturn.importance, 5, 'Desk return event is rated 5 stars');
equal(jan4DeskReturn.seasonalTag, '主力返场', 'Desk return carries 主力返场 tag');
const jan4Update = resolveEventUpdate(jan4DeskReturn, '2026-12-29');
assert.ok(jan4Update, '2027-01-04 desk return carries circled 新 update badge');

// 3. Verify active seasonal context on late-Dec 2026 points directly to 2027-01-04
const ctxDec29 = getSeasonalContext('2026-12-29', '2026-12-01');
equal(
  ctxDec29.activeRegime?.id,
  'seasonal-xmas-yearend-thin-2026',
  'Dec 29 active regime is Christmas-New Year desk vacation & thin liquidity'
);
equal(
  ctxDec29.nextDeskMilestone?.date,
  '2027-01-04',
  'Next seasonal milestone from Dec 29 is 2027-01-04 institutional desk return'
);
equal(ctxDec29.daysToNextMilestone, 3, '2027-01-04 is 3 NYSE trading days after 2026-12-29');

// 4. Verify 12 monthly profiles and 2025..2030 invariants
equal(MONTH_SEASONALITY_PROFILES.length, 12, 'All 12 months have seasonality profiles');
equal(generateSeasonalityEvents(2023), [], 'Years outside 2024..2032 return empty');
equal(generateSeasonalityEvents(2033), [], 'Years outside 2024..2032 return empty');

const allIds = new Set();
let totalEvents = 0;
for (const year of [2025, 2026, 2027, 2028, 2029, 2030]) {
  const yrEvents = generateSeasonalityEvents(year);
  equal(yrEvents.length, 18, `${year} exposes all 18 annual seasonal & desk-flow milestones`);
  for (const ev of yrEvents) {
    allIds.add(ev.id);
    totalEvents++;
    equal(ev.category, 'institutional', `${ev.id}: uses institutional category`);
    equal(ev.certainty, 'calculated', `${ev.id}: marked as calculated rule`);
    equal(
      calendar.getMarketSession(ev.date).isTradingDay,
      true,
      `${ev.id}: anchor date ${ev.date} is a valid US trading day`
    );
    equal(
      ev.stages.before.end < ev.stages.during.start,
      true,
      `${ev.id}: before and during windows do not overlap`
    );
    equal(
      ev.stages.after.start > ev.stages.during.end,
      true,
      `${ev.id}: after and during windows do not overlap`
    );
    equal(
      ev.stages.after.checks.some(c => c.includes('失效边界')),
      true,
      `${ev.id}: includes explicit invalidation boundary`
    );
    for (const st of [ev.stages.before, ev.stages.during, ev.stages.after]) {
      equal(
        calendar.getMarketSession(st.start).isTradingDay &&
          calendar.getMarketSession(st.end).isTradingDay,
        true,
        `${ev.id}: stage endpoints [${st.start}, ${st.end}] are trading days`
      );
    }
  }
}
equal(allIds.size, totalEvents, 'Seasonal event IDs never collide across years');

console.log(`seasonality-events: ${checks} checks passed`);
