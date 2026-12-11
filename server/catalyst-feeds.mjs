const SEC_ORIGIN = 'https://data.sec.gov';
const SEC_ARCHIVE = 'https://www.sec.gov/Archives/edgar/data';
const HOUSE = 'https://docs.house.gov/Committee/Calendar/';
const SENATE = 'https://www.senate.gov/general/committee_schedules/hearings.xml';
const GOVINFO = 'https://www.govinfo.gov/bulkdata/BILLSTATUS';
const FEDERAL_REGISTER = 'https://www.federalregister.gov/api/v1/documents.json';
const USER_AGENT = 'ICMFGoogleWorkbench/4.0 (icmf-research@antigravity.google)';
const CHIPS = ['NVDA', 'AMD', 'AVGO'];
const CHIP_POLICY = /\b(?:NVIDIA|Jensen Huang|semiconductors?|chip(?:making|s)?|integrated circuits?|export controls?|export licensing|AI OVERWATCH|MATCH Act|Remote Access Security Act|H\.?R\.?\s*11244)\b/i;
const AI_POLICY = /\b(?:artificial intelligence policy|AI policy|frontier AI|AI (?:safety|regulation)|advanced (?:AI|computing))\b/i;
const SEC_WATCH = [
  ['NVDA', 1045810, 5], ['AMD', 2488, 4], ['AVGO', 1730168, 4],
  ['AAPL', 320193, 5], ['MSFT', 789019, 5], ['AMZN', 1018724, 5],
  ['META', 1326801, 5], ['GOOGL', 1652044, 5], ['LLY', 59478, 4],
  ['TSLA', 1318605, 5], ['CRWD', 1535527, 4], ['PLTR', 1321655, 4],
  ['MU', 723125, 4], ['MRVL', 1058057, 4], ['ORCL', 1341439, 4], ['ASML', 937966, 4],
];
const BILL_WATCH = [
  ['hr', 11244, 'FY2027 NDAA 国防授权法案', 5, [...CHIPS, 'ASML'], '追踪两院表决、最终一致文本和先进芯片许可、定位验证、设备管制条款。'],
  ['hr', 6875, 'AI OVERWATCH Act', 4, CHIPS, '核对受管制芯片的出口许可与国会审查程序。'],
  ['s', 4281, 'MATCH Act 半导体设备出口管制', 4, ['ASML', 'AMAT', 'LRCX', 'KLAC'], '追踪设备及维保范围、盟友规则与最终生效安排。'],
  ['hr', 2683, 'Remote Access Security Act', 4, [...CHIPS, 'AMZN', 'MSFT', 'GOOGL'], '核对云端、远程访问与最终许可范围。'],
  ['s', 1705, 'Chip Security Act 芯片安全法案', 4, CHIPS, '核对芯片位置验证要求、适用产品和生效安排。'],
];

export const CATALYST_FEED_DEFINITIONS = [
  { id: 'sec-edgar', name: 'SEC EDGAR · 重点公司异常披露', url: SEC_ORIGIN + '/' },
  { id: 'house-hearings', name: '美国众议院 · 听证与审议', url: HOUSE + 'ByWeek.aspx' },
  { id: 'senate-hearings', name: '美国参议院 · 听证与审议', url: SENATE },
  { id: 'govinfo-bills', name: 'GovInfo · 重点法案进展', url: GOVINFO + '/119' },
  { id: 'federal-register', name: 'Federal Register · BIS 芯片监管规则', url: 'https://www.federalregister.gov/agencies/industry-and-security-bureau' },
];

const marketClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const months = 'January February March April May June July August September October November December'.split(' ');
const pad = value => String(value).padStart(2, '0');
const dateOnly = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const clockOnly = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

function eastern(value) {
  const parts = Object.fromEntries(marketClock.formatToParts(value).map(part => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function bumpDate(date, days) {
  const value = new Date(date);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function parseEnglishDate(text) {
  const match = text.match(/\b([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\b/);
  if (!match) return undefined;
  const month = months.findIndex(name => name.toLowerCase() === match[1].toLowerCase()) + 1;
  const date = `${match[3]}-${pad(month)}-${pad(match[2])}`;
  return dateOnly(date) ? date : undefined;
}

function plain(text = '') {
  const entities = { amp: '&', nbsp: ' ', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—' };
  return text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, (entity, key) => {
      if (!key.startsWith('#')) return entities[key.toLowerCase()] || entity;
      const code = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    }).replace(/\s+/g, ' ').trim();
}

function field(xml, tag) {
  return xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'))?.[1] || '';
}

function checkedUrl(value, origin) {
  try {
    const url = new URL(value);
    return url.origin === origin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

async function getBody(url, fetchImpl, { accept = 'text/html, application/xml', userAgent = USER_AGENT } = {}) {
  const response = await fetchImpl(url, {
    headers: { Accept: accept, 'User-Agent': userAgent },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`来源返回 HTTP ${response.status}（${new URL(url).hostname}）`);
  const body = await response.text();
  if (!body || body.length > 3_000_000) throw new Error(`来源响应为空或超出预期（${new URL(url).hostname}）`);
  return body;
}

function getJSON(url, fetchImpl, userAgent) {
  return getBody(url, fetchImpl, { accept: 'application/json', userAgent }).then(JSON.parse);
}

async function inBatches(values, fn, size = 4) {
  const result = [];
  for (let i = 0; i < values.length; i += size) {
    result.push(...await Promise.all(values.slice(i, i + size).map(fn)));
  }
  return result;
}

function secFiling(cik, row, usePrimary = false) {
  const base = `${SEC_ARCHIVE}/${cik}/${row.accessionNumber.replaceAll('-', '')}`;
  return usePrimary && /^[A-Za-z0-9._-]+\.html?$/i.test(row.primaryDocument)
    ? `${base}/${row.primaryDocument}`
    : `${base}/${row.accessionNumber}-index.htm`;
}

function secRows(response, cik, now) {
  const filing = response?.filings?.recent;
  const fields = ['form', 'filingDate', 'reportDate', 'accessionNumber', 'acceptanceDateTime', 'items', 'primaryDocument'];
  if (Number(response?.cik) !== cik || !Array.isArray(filing?.form) || !filing.form.length ||
      fields.some(key => !Array.isArray(filing[key]) || filing[key].length !== filing.form.length)) {
    throw new Error(`EDGAR 提交元数据不完整（CIK ${cik}）`);
  }
  return filing.form.map((_, i) => Object.fromEntries(fields.map(key => [key, filing[key][i]]))).filter(row => {
    const accepted = Date.parse(row.acceptanceDateTime);
    return /^\d{10}-\d{2}-\d{6}$/.test(row.accessionNumber) && dateOnly(row.filingDate) &&
      row.filingDate <= eastern(now).date && (!Number.isFinite(accepted) || accepted <= now.getTime());
  });
}

function secTime(row) {
  if (typeof row.acceptanceDateTime !== 'string' || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(row.acceptanceDateTime)) return undefined;
  const accepted = new Date(row.acceptanceDateTime);
  if (!Number.isFinite(accepted.getTime())) return undefined;
  const wall = eastern(accepted);
  return wall.date === row.filingDate ? wall.time : undefined;
}

function secEvent(row, cik, ticker, spec) {
  const time = secTime(row);
  return {
    id: `sec-${row.accessionNumber}`, kind: 'filing', date: row.filingDate, ...(time ? { time } : {}),
    tickers: [ticker], ...spec,
    sources: [{ name: `SEC EDGAR · ${row.form}`, url: secFiling(cik, row, true) }, ...(spec.sources || [])],
  };
}

async function secReportPeriod(cik, notice, fetchImpl, userAgent) {
  // An NT filing's submissions metadata often reports its filing day as reportDate.
  // Match the accounting period only from the form cover page or filing index.
  for (const primary of [true, false]) {
    try {
      const text = plain(await getBody(secFiling(cik, notice, primary), fetchImpl, { userAgent }));
      const cover = text.match(/\b(?:For Period Ended|Period of Report)\s*:?\s*((?:[A-Za-z]+\s+\d{1,2},?\s+\d{4})|(?:\d{4}-\d{2}-\d{2}))/i)?.[1];
      const period = dateOnly(cover) ? cover : parseEnglishDate(cover || '');
      if (period && period < notice.filingDate) return period;
    } catch {
      // The official notice itself is still actionable when its cover date cannot be read.
    }
  }
  return undefined;
}

const MATERIAL_ITEMS = {
  '1.03': '破产或接管程序',
  '1.05': '重大网络安全事件',
  '2.06': '重大减值',
  '4.02': '历史财务报表可靠性',
};

async function scanSEC(fetchImpl, now, env) {
  const earliest = bumpDate(eastern(now).date, -60);
  const userAgent = env.SEC_USER_AGENT || USER_AGENT;
  const groups = await inBatches(SEC_WATCH, async ([ticker, cik, stars]) => {
    const submission = await getJSON(`${SEC_ORIGIN}/submissions/CIK${String(cik).padStart(10, '0')}.json`, fetchImpl, userAgent);
    const rows = secRows(submission, cik, now).filter(row => row.filingDate >= earliest);
    const events = [];
    for (const notice of rows.filter(row => /^NT 10-[QK]$/.test(row.form))) {
      const form = notice.form.slice(3);
      const period = await secReportPeriod(cik, notice, fetchImpl, userAgent);
      const matched = period && rows.find(row => row.form === form && row.reportDate === period &&
        row.filingDate >= notice.filingDate &&
        (row.filingDate > notice.filingDate || Date.parse(row.acceptanceDateTime) > Date.parse(notice.acceptanceDateTime)));
      const thread = period ? `sec-${ticker}-${form}-${period}` : `sec-${notice.accessionNumber}`;
      events.push(secEvent(notice, cik, ticker, {
        title: `${ticker} ${form} 延迟申报`, stars, thread,
        state: matched ? 'resolved' : 'watch',
        status: matched ? '已补交同报告期' : period ? '待补交核验' : '延期已披露 · 报告期待核',
        summary: `EDGAR 收录 ${notice.form}。${period ? `报告期截至 ${period}。` : '延期通知封面的报告期未能自动复核。'}${matched ? `同报告期的正式 ${form} 于 ${matched.filingDate} ET 提交。` : ''}`,
        watch: '核对延迟原因、内控表述，以及同一报告期后续提交。',
        sources: matched ? [{ name: `SEC EDGAR · 补交 ${form}`, url: secFiling(cik, matched, true) }] : [],
      }));
      if (matched) events.push(secEvent(matched, cik, ticker, {
        title: `${ticker} 正式补交 ${form}`, stars, thread, state: 'published', status: '已补交同报告期',
        summary: `EDGAR 收录截至 ${period} 的正式 ${form}，已与原延期通知核对。`,
        watch: '对照延期通知、风险因素、内控评估及后续 8-K。',
        sources: [{ name: `SEC EDGAR · 原 ${notice.form}`, url: secFiling(cik, notice, true) }],
      }));
    }
    for (const row of rows.filter(item => item.form === '8-K')) {
      const material = String(row.items).split(',').map(code => MATERIAL_ITEMS[code.trim()]).filter(Boolean);
      if (!material.length) continue;
      events.push(secEvent(row, cik, ticker, {
        title: `${ticker} 8-K · ${material.join('、')}`,
        state: 'published', status: '重大事项已披露', stars, followUp: true,
        summary: `EDGAR 披露事项：${material.join('、')}。`,
        watch: '查看披露原文及附件，区分已确认事实、估计影响与待调查事项。',
      }));
    }
    return events;
  });
  return groups.flat();
}

function hearingStatus(date, time, now, notes, closed) {
  if (/\bcancell?ed\b|\bwithdrawn\b/i.test(notes)) return { state: 'cancelled', status: '官方取消' };
  if (/\bpostponed\b/i.test(notes) && !/\brescheduled to\b/i.test(notes)) return { state: 'watch', status: '已延期 · 新日期待定' };
  const wall = eastern(now);
  const passed = date < wall.date || (date === wall.date && time && time < wall.time);
  if (passed) return { state: 'watch', status: closed ? '闭门日程已过 · 跟踪披露' : '日程已过 · 跟踪公开记录' };
  if (/\brescheduled\b/i.test(notes)) return { state: 'scheduled', status: '官方已改期' };
  return { state: 'scheduled', status: closed ? '已排定 · 闭门' : '已排定' };
}

function policyWatch(detail) {
  const chip = CHIP_POLICY.test(detail);
  const ai = AI_POLICY.test(detail);
  if (!chip && !ai) return undefined;
  const named = /\b(?:NVIDIA|Jensen Huang)\b/i.test(detail);
  const core = named || /\b(?:H\.?R\.?\s*11244|export controls?)\b/i.test(detail);
  return {
    stars: core ? 5 : 4,
    tickers: chip ? CHIPS : [],
    watch: chip ? '跟踪官方证词、出口许可范围及半导体产业链后续披露。'
      : '跟踪公开证词、审议结论及后续立法或监管文件。',
  };
}

function senateEvents(xml, now) {
  if (!/<css_meetings_scheduled\b[^>]*\/>/i.test(xml) &&
      !/<css_meetings_scheduled\b[^>]*>[\s\S]*<\/css_meetings_scheduled>/i.test(xml)) {
    throw new Error('参议院未返回有效的听证会 XML');
  }
  const entries = [...xml.matchAll(/<meeting\b[^>]*>([\s\S]*?)<\/meeting>/gi)];
  if (entries.length > 150 || (/<meeting\b/i.test(xml) && !entries.length)) throw new Error('参议院听证条目结构异常');
  return entries.flatMap(([, row]) => {
    const topic = plain(field(row, 'matter'));
    const type = plain(field(row, 'type'));
    const notes = `${type} ${plain(field(row, 'status'))}`;
    const detail = policyWatch(topic);
    if (!detail) return [];
    const id = plain(field(row, 'identifier'));
    const date = plain(field(row, 'date_iso_8601'));
    if (!/^\d+$/.test(id) || !dateOnly(date)) throw new Error('参议院重点日程缺少 ID 或明确日期');
    if (date > bumpDate(eastern(now).date, 21)) return [];
    const time = plain(field(row, 'time_iso_8601')).slice(0, 5);
    const committee = plain(field(row, 'committee'));
    const closed = /\bclosed\b/i.test(type);
    const video = checkedUrl(plain(field(row, 'video_url')), 'https://www.senate.gov');
    return [{
      id: `senate-hearing-${id}`, kind: 'hearing', title: `参议院 · ${topic.slice(0, 225)}`,
      date, ...(clockOnly(time) ? { time } : {}), ...detail, ...hearingStatus(date, time, now, notes, closed),
      summary: `${committee || '参议院委员会'}：${topic.slice(0, 400)}`,
      sources: [{ name: '美国参议院 · 委员会日程', url: SENATE }, ...(video ? [{ name: '官方录像入口', url: video }] : [])],
    }];
  });
}

const HOUSE_COMMITTEES = /Intelligence|Foreign Affairs|East Asia and Pacific|Strategic Competition|Armed Services|Committee on Rules|Homeland Security|Cybersecurity|Artificial Intelligence|Energy and Commerce|Financial Services|Science, Space|Ways and Means/i;

function houseWeekUrl(date) {
  const first = bumpDate(date, -new Date(date).getUTCDay());
  const last = bumpDate(first, 6);
  const stamp = value => value.slice(5).replace('-', '') + value.slice(0, 4);
  return { url: `${HOUSE}ByWeek.aspx?WeekOf=${stamp(first)}_${stamp(last)}`, first, last };
}

function houseCandidates(html, week) {
  const calendar = html.match(/<table\s+class=["']weekly["'][^>]*>([\s\S]*?)<\/table>/i)?.[1];
  const matches = [...(calendar || '').matchAll(/<td\b[^>]*class=["']calendarRow[^"']*["'][^>]*>([\s\S]*?)<\/td>/gi)];
  if (matches.length !== 7) throw new Error('众议院周历结构异常');
  const acceptedDays = matches.map(([, row]) => {
    const match = row.match(/ByDay\.aspx\?DayID=(\d{2})(\d{2})(\d{4})/i);
    return match ? `${match[3]}-${match[1]}-${match[2]}` : undefined;
  });
  if (acceptedDays[0] !== week.first || acceptedDays.at(-1) !== week.last) throw new Error('众议院周历返回了不同日期范围');
  return matches.flatMap(([, day], i) => [...day.matchAll(/<p>\s*<span\b[^>]*>\s*<b>([\s\S]*?)<\/b>[\s\S]*?ByEvent\.aspx\?EventID=(\d+)\b[\s\S]*?<\/p>/gi)]
    .filter(([, committee]) => HOUSE_COMMITTEES.test(plain(committee)))
    .map(([, , id]) => ({ id, date: acceptedDays[i] })));
}

function houseEvent(html, id, now) {
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const when = html.match(/<p\s+class=["']meetingTime["'][^>]*>([\s\S]*?)<\/p>/i)?.[1];
  if (!heading || !when) throw new Error(`众议院活动 ${id} 缺少官方主题或日期`);
  const title = plain(heading.split(/<small\b/i)[0]);
  const topic = title.replace(/^(Hearing|Meeting|Markup)\s*:\s*/i, '');
  const witness = [...html.matchAll(/<div\s+class=["']witnessPanel["'][^>]*>\s*<p>([\s\S]*?)<\/p>/gi)]
    .map(([, value]) => plain(value)).join('；');
  const detail = policyWatch(`${topic} ${witness}`);
  if (!detail) return undefined;
  const date = parseEnglishDate(plain(when));
  if (!date) throw new Error(`众议院活动 ${id} 日期格式异常`);
  const wall = plain(when).match(/\b(\d{1,2}):(\d{2})\s*(AM|PM)\b/i);
  const rawTime = wall ? `${pad(Number(wall[1]) % 12 + (wall[3].toUpperCase() === 'PM' ? 12 : 0))}:${wall[2]}` : undefined;
  const time = clockOnly(rawTime) ? rawTime : undefined;
  const notes = [...html.matchAll(/<(?:span|strong)\s+class=["']status-alert["'][^>]*>([\s\S]*?)<\/(?:span|strong)>/gi)]
    .map(([, value]) => plain(value)).join(' ');
  const person = /\bJensen Huang\b/i.test(witness) ? '黄仁勋 · ' : '';
  const committee = plain(field(heading, 'blockquote'));
  return {
    id: `house-hearing-${id}`, kind: 'hearing', title: `众议院 · ${person}${topic.slice(0, 200)}`,
    date, ...(time ? { time } : {}), ...detail,
    ...hearingStatus(date, time, now, notes, /\bclosed\b/i.test(topic)),
    summary: `${committee || '众议院委员会'}：${topic.slice(0, 330)}${witness ? `。官方列席人员：${witness.slice(0, 220)}` : ''}`,
    sources: [{ name: '众议院 · 官方日程详情', url: `${HOUSE}ByEvent.aspx?EventID=${id}` }],
  };
}

async function scanHouse(fetchImpl, now) {
  const today = eastern(now).date;
  const weeks = [houseWeekUrl(today), houseWeekUrl(bumpDate(today, 7))];
  const pages = await Promise.all(weeks.map(async week => houseCandidates(await getBody(week.url, fetchImpl), week)));
  const byId = new Map(pages.flat().map(candidate => [candidate.id, candidate]));
  const candidates = [...byId.values()];
  if (candidates.length > 20) throw new Error('众议院重点委员会日程超过本轮扫描上限');
  const rows = await inBatches(candidates, async ({ id }) =>
    houseEvent(await getBody(`${HOUSE}ByEvent.aspx?EventID=${id}`, fetchImpl), id, now));
  return rows.filter(Boolean);
}

function billPhase(action) {
  if (/\b(?:became|signed into) (?:public )?law\b|\bsigned by (?:the )?president\b/i.test(action)) return ['已签署／成法', 'resolved'];
  if (/\bvetoed by (?:the )?president\b/i.test(action)) return ['总统否决', 'watch'];
  if (/\bpresented to (?:the )?president\b/i.test(action)) return ['送交总统', 'watch'];
  if (/\b(?:rules committee resolution|rule provides for consideration|failed to pass|motion to reconsider)\b/i.test(action)) return ['程序或规则进展', 'watch'];
  if (/\bpassed (?:the )?(?:house|senate)\b|\b(?:house|senate) passed\b/i.test(action)) return ['一院通过', 'watch'];
  if (/\b(?:ordered to be reported|reported by)\b/i.test(action)) return ['委员会进展', 'watch'];
  if (/\breferred to\b/i.test(action)) return ['转交委员会', 'watch'];
  return ['议案状态更新', 'watch'];
}

async function scanBills(fetchImpl) {
  return inBatches(BILL_WATCH, async ([type, number, title, stars, tickers, watch]) => {
    const url = `${GOVINFO}/119/${type}/BILLSTATUS-119${type}${number}.xml`;
    const xml = await getBody(url, fetchImpl, { accept: 'application/xml' });
    const bill = field(field(xml, 'billStatus'), 'bill');
    // Other sections (e.g. relatedBills) may have their own latestAction.
    const matches = [...bill.matchAll(/<latestAction\b[^>]*>([\s\S]*?)<\/latestAction>/gi)];
    const action = matches.at(-1)?.[1] || '';
    const date = plain(field(action, 'actionDate'));
    const actionText = plain(field(action, 'text'));
    if (plain(field(bill, 'number')) !== String(number) || plain(field(bill, 'type')).toLowerCase() !== type ||
        !dateOnly(date) || !actionText) throw new Error(`GovInfo 法案 ${type.toUpperCase()} ${number} 状态格式异常`);
    const [status, state] = billPhase(actionText);
    const code = type === 's' ? `S. ${number}` : `H.R. ${number}`;
    const chamber = type === 's' ? 'senate' : 'house';
    return {
      id: `congress-119-${type}-${number}`, kind: 'bill', title: `${code} · ${title}`,
      date, status, state, stars, tickers, summary: `GovInfo 最近动作：${actionText.slice(0, 380)}`, watch, revisionKey:actionText.slice(0, 1000),
      sources: [{ name: 'GovInfo · 美国政府出版局状态', url },
        { name: 'Congress.gov · 法案全文与行动', url: `https://www.congress.gov/bill/119th-congress/${chamber}-bill/${number}` }],
    };
  });
}

async function scanRules(fetchImpl, now) {
  const today = eastern(now).date;
  const url = new URL(FEDERAL_REGISTER);
  url.searchParams.set('per_page', '100');
  url.searchParams.set('conditions[publication_date][gte]', bumpDate(today, -60));
  url.searchParams.set('conditions[publication_date][lte]', today);
  url.searchParams.append('conditions[agencies][]', 'industry-and-security-bureau');
  for (const fieldName of ['document_number', 'title', 'publication_date', 'effective_on', 'comments_close_on', 'html_url', 'type']) {
    url.searchParams.append('fields[]', fieldName);
  }
  const body = await getJSON(url.href, fetchImpl);
  if (!Array.isArray(body?.results) || typeof body.count !== 'number' || body.count > body.results.length) {
    throw new Error('Federal Register 结果不完整或超出本轮扫描上限');
  }
  return body.results.flatMap(row => {
    if (typeof row.title !== 'string' || typeof row.type !== 'string') throw new Error('Federal Register 返回了无标题或类型的文档');
    if (!CHIP_POLICY.test(row.title) && !AI_POLICY.test(row.title)) return [];
    if (!/rule/i.test(row.type)) return [];
    const link = checkedUrl(row.html_url, 'https://www.federalregister.gov');
    if (!/^\d{4}-\d{5}$/.test(row.document_number) || !dateOnly(row.publication_date) || !link) {
      throw new Error('Federal Register 重点规则缺少文档编号、日期或有效链接');
    }
    const thread = `bis-${row.document_number}`;
    const base = {
      kind: 'rule', thread, stars: CHIP_POLICY.test(row.title) ? 5 : 4,
      tickers: CHIP_POLICY.test(row.title) ? CHIPS : [],
      summary: `BIS 联邦公报文件 ${row.document_number}：${row.title.slice(0, 280)}`,
      watch: '核对具体适用范围、生效安排、评论期和后续修订。',
      sources: [{ name: 'Federal Register · BIS 规则正文', url: link }],
    };
    const proposed = /proposed/i.test(row.type);
    const result = [{
      ...base, id: `${thread}-publication`, date: row.publication_date,
      title: `BIS · ${row.title.slice(0, 180)}`,
      status: proposed ? '提案已刊登' : '规则已刊登', state: 'published', followUp:true,
    }];
    if (!proposed && dateOnly(row.effective_on) && row.effective_on !== row.publication_date) result.push({
      ...base, id: `${thread}-effective`, date: row.effective_on, title: `BIS 规则生效 · ${row.title.slice(0, 170)}`,
      status: row.effective_on < today ? '已到生效日' : '官方生效日', state: row.effective_on < today ? 'published' : 'scheduled',
    });
    if (dateOnly(row.comments_close_on)) result.push({
      ...base, id: `${thread}-comments`, date: row.comments_close_on, title: `BIS 规则征询截止 · ${row.title.slice(0, 160)}`,
      status: row.comments_close_on < today ? '已过征询截止日' : '官方征询截止日',
      state: row.comments_close_on < today ? 'resolved' : 'scheduled',
    });
    return result;
  });
}

export async function scanCatalystSource(key, { fetchImpl = fetch, now = new Date(), env = {} } = {}) {
  const instant = new Date(now);
  if (!Number.isFinite(instant.getTime())) throw new Error('预警扫描基准日期无效');
  switch (key) {
    case 'sec-edgar': return scanSEC(fetchImpl, instant, env);
    case 'house-hearings': return scanHouse(fetchImpl, instant);
    case 'senate-hearings': return senateEvents(await getBody(SENATE, fetchImpl, { accept: 'application/xml' }), instant);
    case 'govinfo-bills': return scanBills(fetchImpl);
    case 'federal-register': return scanRules(fetchImpl, instant);
    default: throw new Error('未知的预警来源');
  }
}
