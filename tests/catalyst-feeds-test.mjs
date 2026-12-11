import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALYST_FEED_DEFINITIONS, scanCatalystSource } from '../server/catalyst-feeds.mjs';

const now = '2026-12-11T04:00:00Z';
const text = value => new Response(value);
const json = value => Response.json(value);

test('SEC pairs by accounting period from NT cover, keeps ET and ignores routine results', async () => {
  const records = [
    ['8-K', '2026-12-10', '2026-12-09', '0001045810-26-000103', '2026-12-10T14:01:00Z', '1.05,9.01', 'material.htm'],
    ['8-K', '2026-12-09', '2026-12-09', '0001045810-26-000102', '2026-12-09T23:10:00Z', '2.02,9.01', 'routine.htm'],
    ['10-Q', '2026-12-09', '2026-10-25', '0001045810-26-000101', '2026-12-09T21:41:29Z', '', 'quarter.htm'],
    ['10-Q', '2026-12-08', '2026-10-31', '0001045810-26-000100', '2026-12-08T19:55:00Z', '', 'unrelated.htm'],
    ['NT 10-Q', '2026-12-04', '2026-12-04', '0001045810-26-000095', '2026-12-04T21:45:13Z', '', 'notice.htm'],
  ];
  const keys = ['form', 'filingDate', 'reportDate', 'accessionNumber', 'acceptanceDateTime', 'items', 'primaryDocument'];
  const responseFor = (url, blocked = false) => {
    if (url.endsWith('/notice.htm')) return blocked ? new Response(null, { status: 403 }) : text('<font>For Period Ended&#58;</font> October 25, 2026');
    if (url.endsWith('-index.htm')) return new Response(null, { status: 403 });
    const cik = url.match(/CIK(\d+)\.json$/)?.[1];
    assert.ok(cik, url);
    const filings = Number(cik) === 1045810 ? records : [records[1]];
    return json({ cik, filings: { recent: Object.fromEntries(keys.map((key, i) => [key, filings.map(row => row[i])])) } });
  };
  const result = await scanCatalystSource('sec-edgar', { now, fetchImpl: url => responseFor(url) });
  assert.equal(result.length, 3);
  assert.deepEqual(result.map(row => [row.id, row.state, row.time]), [
    ['sec-0001045810-26-000095', 'resolved', '16:45'],
    ['sec-0001045810-26-000101', 'published', '16:41'],
    ['sec-0001045810-26-000103', 'published', '09:01'],
  ]);
  assert.equal(result[0].thread, result[1].thread);
  const partial = await scanCatalystSource('sec-edgar', { now, fetchImpl: url => responseFor(url, true) });
  assert.equal(partial.length, 2);
  assert.equal(partial[0].status, '延期已披露 · 报告期待核');
  assert.equal(partial[0].state, 'watch');
});

test('Senate statuses distinguish postponement, cancellation and closed dates that passed', async () => {
  const meeting = (id, date, type, matter, status = '') => `<meeting>
    <identifier>${id}</identifier><committee>Banking</committee><type>${type}</type>
    <date_iso_8601>${date}</date_iso_8601><time_iso_8601>09:00:00</time_iso_8601>
    <matter>${matter}</matter><status>${status}</status></meeting>`;
  const xml = `<css_meetings_scheduled>
    ${meeting(1, '2026-12-17', 'Open Hearing', 'Export controls &amp; protection')}
    ${meeting(2, '2026-12-17', 'Open Hearing', 'Export controls', 'Postponed')}
    ${meeting(3, '2026-12-17', 'Open Hearing', 'Export controls', 'Cancelled')}
    ${meeting(4, '2026-12-10', 'Closed Hearing', 'Export controls')}
    ${meeting(5, '2026-12-17', 'Open Hearing', 'Budget Review')}
  </css_meetings_scheduled>`;
  const result = await scanCatalystSource('senate-hearings', { now, fetchImpl: () => text(xml) });
  assert.deepEqual(result.map(row => row.state), ['scheduled', 'watch', 'cancelled', 'watch']);
  assert.match(result[0].summary, /controls & protection/);
  assert.match(result[3].status, /闭门/);
});

test('House follows a rescheduled activity detail and checks the weekly coverage', async () => {
  function weekly(firstDay) {
    const days = Array.from({ length: 7 }, (_, offset) => {
      const day = String(firstDay + offset).padStart(2, '0');
      const listing = day === '09' ? '<p><span title="Intelligence"><b>Permanent Select Committee on Intelligence</b></span><a href="ByEvent.aspx?EventID=119632">Details</a></p>' : '';
      return `<td class="calendarRow11"><a href="ByDay.aspx?DayID=12${day}2026">Day</a>${listing}</td>`;
    });
    return `<table class="weekly">${days.join('')}</table>`;
  }
  const html = `<h1>Hearing: Foreign CI Threats (CLOSED)<small><blockquote>House Intelligence</blockquote></small></h1>
    <p class="meetingTime">Thursday, December 10, 2026 (2:00 PM)</p>
    <strong class="status-alert">Meeting was rescheduled to the time above.</strong>
    <div class="witnessPanel"><p>Mr. Jensen Huang<br>NVIDIA</p></div>`;
  const getter = url => text(url.includes('EventID') ? html : weekly(url.includes('12062026') ? 6 : 13));
  const result = await scanCatalystSource('house-hearings', { now, fetchImpl: getter });
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'house-hearing-119632');
  assert.equal(result[0].date, '2026-12-10');
  assert.equal(result[0].time, '14:00');
  assert.match(result[0].title, /黄仁勋/);
  await assert.rejects(scanCatalystSource('house-hearings', { now, fetchImpl: () => text(weekly(6)) }), /不同日期范围/);
});

test('GovInfo uses the primary bill stage and distinguishes rules and enactment', async () => {
  const fetchImpl = url => {
    const [, type, number] = url.match(/BILLSTATUS-119(hr|s)(\d+)\.xml$/);
    const action = number === '11244' ? 'Rules Committee Resolution Reported. Rule provides for consideration.' :
      number === '4281' ? 'Became Public Law No. 119-100.' : 'Referred to the Committee.';
    return text(`<billStatus><bill><number>${number}</number><type>${type}</type>
      <relatedBills><item><latestAction><actionDate>2026-12-08</actionDate><text>Passed Senate</text></latestAction></item></relatedBills>
      <latestAction><actionDate>2026-12-09</actionDate><text>${action}</text></latestAction>
    </bill></billStatus>`);
  };
  const result = await scanCatalystSource('govinfo-bills', { now, fetchImpl });
  assert.equal(result.find(row => row.id === 'congress-119-hr-11244').status, '程序或规则进展');
  assert.equal(result.find(row => row.id === 'congress-119-s-4281').state, 'resolved');
});

test('Federal Register returns separate publication, effective and deadline dates', async () => {
  const row = { title: 'Addressing Remote Access to Advanced Semiconductors', type: 'Rule', publication_date: '2026-11-19',
    effective_on: '2026-12-14', comments_close_on: '2027-01-19', document_number: '2026-23529',
    html_url: 'https://www.federalregister.gov/documents/example' };
  const result = await scanCatalystSource('federal-register', {
    now,
    fetchImpl: () => json({ results: [row], count: 1 }),
  });
  assert.deepEqual(result.map(item => [item.state, item.date]), [
    ['published', '2026-11-19'], ['scheduled', '2026-12-14'], ['scheduled', '2027-01-19'],
  ]);
  await assert.rejects(scanCatalystSource('federal-register', { now, fetchImpl: () => json({ results: [row], count: 2 }) }), /不完整/);
});

test('source failures are distinguishable from valid empty coverage', async () => {
  assert.equal(CATALYST_FEED_DEFINITIONS.length, 5);
  await assert.rejects(scanCatalystSource('senate-hearings', { now, fetchImpl: () => text('<html>blocked</html>') }), /无效|有效/);
  assert.deepEqual(await scanCatalystSource('senate-hearings', { now, fetchImpl: () => text('<css_meetings_scheduled/>') }), []);
  await assert.rejects(scanCatalystSource('senate-hearings', { now, fetchImpl: () => new Response(null, { status: 403 }) }), /403/);
});
