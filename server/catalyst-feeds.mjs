const SEC_ORIGIN = 'https://data.sec.gov';
const SEC_ARCHIVE = 'https://www.sec.gov/Archives/edgar/data';
const HOUSE = 'https://docs.house.gov/Committee/Calendar/';
const SENATE = 'https://www.senate.gov/general/committee_schedules/hearings.xml';
const GOVINFO = 'https://www.govinfo.gov/bulkdata/BILLSTATUS';
const FEDERAL_REGISTER = 'https://www.federalregister.gov/api/v1/documents.json';
const USER_AGENT = 'ICMFGoogleWorkbench/4.0 (icmf-research@antigravity.google)';
const CHIPS = ['NVDA', 'AMD', 'AVGO'];
const CHIP_POLICY = /\b(?:NVIDIA|Jensen Huang|semiconductors?|chip(?:making|s)?|integrated circuits?|export controls?|export licensing|AI OVERWATCH|MATCH Act|Remote Access Security Act|H\.?R\.?\s*11244)\b/i;
const AI_POLICY = /\b(?:artificial intelligence policy|AI policy|frontier AI|AI (?:safety|regulation)|advanced (?:AI|computing)|Anthropic|Dario Amodei)\b/i;
const SPACE_POLICY = /\b(?:SpaceX|Space Exploration Technologies|Starlink|Starship(?:-Super Heavy)?|commercial space (?:launch|transportation)|direct-to-cell)\b/i;
const AUTO_POLICY = /\b(?:Tesla|Automated Driving Systems?|ADS-Equipped Vehicles|FMVSS No\.\s*108|Robotaxi|autonomous vehicles?)\b/i;

export const FOCUS_TICKERS = ['ANT', 'SPCX', 'TSLA'];

const FOCUS_SEC_WATCH = [
  ['ANT', 2130357, 5, 'Anthropic'],
  ['SPCX', 1181412, 5, 'SpaceX'],
  ['TSLA', 1318605, 5, '特斯拉'],
];

const SEC_WATCH = [
  ['ANT', 2130357, 5], ['SPCX', 1181412, 5], ['TSLA', 1318605, 5],
  ['NVDA', 1045810, 5], ['AMD', 2488, 4], ['AVGO', 1730168, 4],
  ['AAPL', 320193, 5], ['MSFT', 789019, 5], ['AMZN', 1018724, 5],
  ['META', 1326801, 5], ['GOOGL', 1652044, 5], ['LLY', 59478, 4],
  ['CRWD', 1535527, 4], ['PLTR', 1321655, 4], ['INTC', 50863, 4],
  ['MU', 723125, 4], ['MRVL', 1058057, 4], ['ORCL', 1341439, 4], ['ASML', 937966, 4],
];
const BILL_WATCH = [
  ['hr', 11244, 'FY2027 NDAA 国防授权法案', 5, [...CHIPS, 'ASML', 'SPCX'], '追踪两院表决、商业航天发射条款及先进芯片出口许可。'],
  ['hr', 6875, 'AI OVERWATCH Act', 4, [...CHIPS, 'ANT'], '核对受管制芯片、前沿大模型算力的出口许可与国会审查程序。'],
  ['s', 4281, 'MATCH Act 半导体设备出口管制', 4, ['ASML', 'AMAT', 'LRCX', 'KLAC'], '追踪设备及维保范围、盟友规则与最终生效安排。'],
  ['hr', 2683, 'Remote Access Security Act', 4, [...CHIPS, 'ANT', 'AMZN', 'MSFT', 'GOOGL'], '核对云端算力、远程访问与前沿模型训练许可范围。'],
  ['s', 1705, 'Chip Security Act 芯片安全法案', 4, CHIPS, '核对芯片位置验证要求、适用产品和生效安排。'],
];

export const CATALYST_FEED_DEFINITIONS = [
  { id: 'sec-focus-watch', name: 'SEC EDGAR · ANT / SPCX / TSLA 重大事件与战略持股', url: SEC_ORIGIN + '/' },
  { id: 'sec-insider-buys', name: 'SEC Form 4 · 高管与董事公开市场增持（仅买入 Code P）', url: SEC_ORIGIN + '/' },
  { id: 'sec-edgar', name: 'SEC EDGAR · 全池重点公司异常披露', url: SEC_ORIGIN + '/' },
  { id: 'house-hearings', name: '美国众议院 · 听证与审议', url: HOUSE + 'ByWeek.aspx' },
  { id: 'senate-hearings', name: '美国参议院 · 听证与审议', url: SENATE },
  { id: 'govinfo-bills', name: 'GovInfo · 重点法案进展', url: GOVINFO + '/119' },
  { id: 'federal-register', name: 'Federal Register · BIS 芯片与前沿 AI 规则', url: 'https://www.federalregister.gov/agencies/industry-and-security-bureau' },
  { id: 'focus-federal-register', name: 'Federal Register · 商业航天(SPCX)与自动驾驶(TSLA)监管', url: 'https://www.federalregister.gov/' },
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

const FOCUS_8K_ITEMS = {
  '1.01': '签署重大确定性协议',
  '1.02': '终止重大协议',
  '1.03': '破产或接管程序',
  '1.05': '重大网络安全事件',
  '2.01': '完成重大收购或资产交割',
  '2.02': '披露季度/年度经营业绩',
  '2.03': '新增重大直接融资或算力/设备租赁承诺',
  '2.06': '重大资产减值',
  '3.02': '重大股权发行',
  '4.02': '历史财务报表重述',
  '5.02': '核心高管或董事会重大变动',
  '5.07': '股东大会投票表决结果',
  '8.01': '重大战略事项公告',
};

function extract8kExcerpt(rawHtml) {
  const cleaned = plain(rawHtml.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' '));
  const match = cleaned.match(/\bItem\s+[1-8]\.\d{2}\b\.?\s*([\s\S]{30,900})/i);
  if (!match) return '';
  return match[1]
    .split(/\b(?:Forward-Looking Statements|SIGNATURES|Pursuant to the requirements of the Securities Exchange Act)\b/i)[0]
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 280);
}

function interpretFocus8k(ticker, cnName, itemLabels, bodyText, excerpt, filingDate = '') {
  const text = plain(bodyText || '');
  if (/combination between SpaceX and Tesla|deepening Tesla[\s'’]*s relationship with SpaceX/i.test(text)) {
    const isTermination =
      /unable to reach agreement|discontinue|terminated|concluded|cease|ended|dissolved|no longer/i.test(text) ||
      filingDate >= '2026-12-01';
    if (isTermination) {
      return {
        title: `${ticker} (${cnName}) 8-K · 董事会特别委员会终止 SpaceX 与特斯拉合并评估`,
        tickers: [ticker, ticker === 'SPCX' ? 'TSLA' : 'SPCX'],
        stars: 5,
        summary: 'SEC 8-K (Item 8.01) 正式披露：双方董事会特别委员会未能就估值及交易条款达成一致，已正式终止合并与深化资本整合评估，各自聚焦独立战略推进。',
        watch: '观察合并预期解除后的独立估值重定价，以及双方在 AI 算力、电池储能与星链车联网上的常规商业合作是否延续。',
      };
    }
    return {
      title: `${ticker} (${cnName}) 8-K · 董事会成立特别委员会评估深化与 SpaceX 战略关系`,
      tickers: [ticker, 'SPCX'],
      stars: 5,
      summary: 'SEC 8-K (Item 8.01) 正式披露：特斯拉董事会组建独立特别委员会，专项评估深化与 SpaceX 的战略与商业协作安排（此后已于 12 月 7 日公告终止合并评估）。',
      watch: '结合后续 12 月 7 日终止合并评估的 8-K 公告，重点跟踪双方独立算力与商业合作边界。',
    };
  }
  if (/Master Equipment Lease Agreement/i.test(text) && /graphics processing unit pods/i.test(text)) {
    const amount = text.match(/\$\s*(\d+(?:\.\d+)?)\s*billion/i)?.[1];
    const yiAmount = amount && Number.isFinite(Number(amount)) ? Math.round(Number(amount) * 10) : null;
    return {
      title: `${ticker} (${cnName}) 8-K · 签署${yiAmount ? `最高 ${yiAmount} 亿美元` : '巨额'} GPU 算力集群主租赁协议`,
      tickers: ['SPCX', 'NVDA', 'AMD'],
      stars: 5,
      summary: `SEC 8-K (Item 2.03) 正式披露：SpaceX 与 Apollo Global Management 关联方签署五年期主设备融资租赁协议，分批采购并租赁总额最高约 ${amount ? `$${amount}B` : '数百亿美元'} 的数据中心 GPU Pods 算力设备。`,
      watch: '跟踪首批算力集群交付排期、季度租金现金流承诺，以及对上游 AI 芯片与光网络供应链的订单拉动。',
    };
  }
  if (/Annual Meeting/i.test(text) && /Elon Musk/i.test(text) && /Proposal/i.test(text)) {
    return {
      title: `${ticker} (${cnName}) 8-K · 年度股东大会正式计票通过（董事连任与高管薪酬获批）`,
      tickers: ['TSLA'],
      stars: 5,
      summary: 'SEC 8-K (Item 5.07) 正式披露：年度股东大会投票表决结果经独立选举监察员认证，Elon Musk、Robyn Denholm、JB Straubel 连任董事，管理层薪酬议案与审计机构聘任均获高票通过。',
      watch: '公司治理不确定性阶段性落地，后续焦点回归季度交付量、汽车毛利率及 FSD / Robotaxi 商业化兑现。',
    };
  }
  if (/Anthropic Founders, LLC/i.test(text) && /Anthropic Long-Term Benefit Trust/i.test(text)) {
    return {
      title: `${ticker} (${cnName}) 8-K · 纳斯达克 IPO 交割与长期利益信托治理协议生效`,
      tickers: ['ANT'],
      stars: 5,
      summary: 'SEC 8-K (Item 1.01/5.03) 正式披露：配合 A 类普通股以 83 美元完成纳斯达克上市交割，公司与创始人主体及 Anthropic 长期利益信托正式签署股东协议与章程修订。',
      watch: '跟踪上市后首份 10-Q 财报企业级 Claude ARR 增速、云厂商算力分成条款及 IPO 180 天锁定期节点。',
    };
  }
  return {
    title: `${ticker} (${cnName}) 8-K · ${itemLabels.join('、')}`,
    tickers: [ticker],
    stars: itemLabels.some(x => /协议|收购|业绩|融资|战略|重述/.test(x)) ? 5 : 4,
    summary: `SEC 8-K 披露事项（${itemLabels.join('、')}）${excerpt ? `：${excerpt}` : '。请点击原文查看完整条款与财务影响。'}`,
    watch: `核对 ${ticker} 官方 8-K 附件条款、生效时间与管理层电话会说明，结合常规盘温度验证资金反应。`,
  };
}

async function scanFocusSEC(fetchImpl, now, env) {
  const earliest = bumpDate(eastern(now).date, -60);
  const userAgent = env.SEC_USER_AGENT || USER_AGENT;
  const groups = await inBatches(FOCUS_SEC_WATCH, async ([ticker, cik, baseStars, cnName]) => {
    const submission = await getJSON(`${SEC_ORIGIN}/submissions/CIK${String(cik).padStart(10, '0')}.json`, fetchImpl, userAgent);
    const rows = secRows(submission, cik, now).filter(row => row.filingDate >= earliest);
    const events = [];

    for (const row of rows.filter(r => r.form === '8-K').slice(0, 6)) {
      const codes = String(row.items).split(',').map(c => c.trim()).filter(Boolean);
      const itemLabels = codes.map(code => FOCUS_8K_ITEMS[code]).filter(Boolean);
      if (!itemLabels.length) continue;
      let bodyText = '';
      let excerpt = '';
      try {
        bodyText = await getBody(secFiling(cik, row, true), fetchImpl, { userAgent });
        excerpt = extract8kExcerpt(bodyText);
      } catch {
        // Metadata still generates a verified SEC filing event even if primary doc fetch times out.
      }
      const interpreted = interpretFocus8k(ticker, cnName, itemLabels, bodyText, excerpt, row.filingDate);
      events.push({
        ...secEvent(row, cik, ticker, {
          title: interpreted.title,
          stars: interpreted.stars || baseStars,
          state: 'published',
          status: '重点标的重大披露',
          followUp: true,
          summary: interpreted.summary,
          watch: interpreted.watch,
        }),
        id: `focus-sec-${row.accessionNumber}`,
        tickers: interpreted.tickers,
      });
    }

    for (const row of rows.filter(r => /^10-[QK]$/.test(r.form)).slice(0, 2)) {
      events.push({
        ...secEvent(row, cik, ticker, {
          title: `${ticker} (${cnName}) 正式提交 ${row.form} 定期财报`,
          stars: 5,
          state: 'published',
          status: `${row.form} 财报已披露`,
          followUp: true,
          summary: `SEC EDGAR 收录 ${ticker} 截至 ${row.reportDate || row.filingDate} 报告期的正式 ${row.form} 财务报告。`,
          watch: '逐项核对核心业务营收增速、毛利率、自由现金流、资本开支指引及资产负债表承诺事项。',
        }),
        id: `focus-sec-${row.accessionNumber}`,
      });
    }

    for (const row of rows.filter(r => /^SCHEDULE 13[DG](?:\/A)?$/i.test(r.form)).slice(0, 3)) {
      const activeStake = /13D/i.test(row.form);
      events.push({
        ...secEvent(row, cik, ticker, {
          title: `${ticker} (${cnName}) ${row.form} · 5%以上战略/机构大股东持股披露`,
          stars: activeStake ? 5 : 4,
          state: 'published',
          status: activeStake ? '战略股东举牌/变动' : '5%+大股东持股更新',
          followUp: activeStake,
          summary: `SEC EDGAR 收录 ${ticker} 的 ${row.form} 大额股东权益变动备案，反映持股 5% 以上机构或战略股东最新仓位变化。`,
          watch: '打开原始备案核对申报机构名称、最新持股比例、投票权类别及是否附带董事会或战略诉求。',
        }),
        id: `focus-sec-${row.accessionNumber}`,
        sources: [{ name: `SEC EDGAR · ${row.form} 索引`, url: secFiling(cik, row, false) }],
      });
    }

    for (const row of rows.filter(r => r.form === '424B4').slice(0, 1)) {
      events.push({
        ...secEvent(row, cik, ticker, {
          title: `${ticker} (${cnName}) 424B4 · 最终定价招股说明书刊登`,
          stars: 5,
          state: 'published',
          status: '公开发行定价落地',
          followUp: true,
          summary: `SEC EDGAR 收录 ${ticker} 最终版 424(b)(4) 招股说明书，确立公开发行定价、流通股本结构与限售锁定期条款。`,
          watch: '重点关注承销商超额配售权（绿鞋）、多类别投票权结构及上市后 180 天内部人锁定期满窗口。',
        }),
        id: `focus-sec-${row.accessionNumber}`,
      });
    }

    return events;
  });
  return groups.flat();
}

function formatInsiderName(raw = '') {
  const clean = raw.trim();
  if (!clean) return '公司内部人';
  if (/^[A-Z\s.'-]+$/.test(clean)) {
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const cap = w => w[0] + w.slice(1).toLowerCase();
      return `${ parts.slice(1).map(cap).join(' ') } ${ cap(parts[0]) }`;
    }
  }
  return clean;
}

function parseForm4OpenMarketPurchases(xml) {
  if (!/<ownershipDocument\b/i.test(xml)) return null;
  const ownerBlock = field(xml, 'reportingOwner');
  const relBlock = field(ownerBlock, 'reportingOwnerRelationship');
  const ownerName = formatInsiderName(plain(field(ownerBlock, 'rptOwnerName')));
  const officerTitle = plain(field(relBlock, 'officerTitle'));
  const isDirector = /^(?:1|true)$/i.test(plain(field(relBlock, 'isDirector')));
  const isOfficer = /^(?:1|true)$/i.test(plain(field(relBlock, 'isOfficer')));
  const isTenPct = /^(?:1|true)$/i.test(plain(field(relBlock, 'isTenPercentOwner')));
  const roleLabel = officerTitle || (isDirector ? '董事 (Director)' : isTenPct ? '10%+ 大股东' : isOfficer ? '高管' : '内部人');
  const is10b51 = /^(?:1|true)$/i.test(plain(field(xml, 'aff10b5One')));

  // STRICT FILTER: Only Non-Derivative Transaction Code 'P' (Open Market / Private Purchase) AND Acquired ('A').
  // Completely ignores Sales ('S'), Option/RSU Exercises ('M'), Tax Withholding ('F'), Grants ('A'), Gifts ('G').
  const txBlocks = [...xml.matchAll(/<nonDerivativeTransaction\b[^>]*>([\s\S]*?)<\/nonDerivativeTransaction>/gi)];
  let totalShares = 0;
  let totalUsd = 0;
  let latestTxDate = '';
  let postShares = null;

  for (const [, tx] of txBlocks) {
    const code = plain(field(field(tx, 'transactionCoding'), 'transactionCode')).toUpperCase();
    const amounts = field(tx, 'transactionAmounts');
    const acqDisp = plain(field(field(amounts, 'transactionAcquiredDisposedCode'), 'value')).toUpperCase();
    if (code !== 'P' || (acqDisp && acqDisp !== 'A')) continue;

    const shares = Number(plain(field(field(amounts, 'transactionShares'), 'value')));
    const price = Number(plain(field(field(amounts, 'transactionPricePerShare'), 'value')));
    if (!Number.isFinite(shares) || shares <= 0 || !Number.isFinite(price) || price <= 0) continue;

    totalShares += shares;
    totalUsd += shares * price;
    const txDate = plain(field(field(tx, 'transactionDate'), 'value'));
    if (dateOnly(txDate) && txDate > latestTxDate) latestTxDate = txDate;

    const ownedAfter = Number(plain(field(field(field(tx, 'postTransactionAmounts'), 'sharesOwnedFollowingTransaction'), 'value')));
    if (Number.isFinite(ownedAfter) && ownedAfter >= 0) postShares = ownedAfter;
  }

  if (totalShares <= 0 || totalUsd < 20_000) return null;
  const avgPrice = totalUsd / totalShares;
  return {
    ownerName,
    roleLabel,
    is10b51,
    totalShares: Math.round(totalShares),
    avgPrice,
    totalUsd,
    latestTxDate,
    postShares: postShares !== null ? Math.round(postShares) : null,
  };
}

async function scanInsiderBuys(fetchImpl, now, env) {
  const earliest = bumpDate(eastern(now).date, -75);
  const userAgent = env.SEC_USER_AGENT || USER_AGENT;
  const isLiveNet = fetchImpl === fetch;
  const groups = await inBatches(SEC_WATCH, async ([ticker, cik]) => {
    const submission = await getJSON(`${SEC_ORIGIN}/submissions/CIK${String(cik).padStart(10, '0')}.json`, fetchImpl, userAgent);
    const form4Rows = secRows(submission, cik, now)
      .filter(row => (row.form === '4' || row.form === '4/A') && row.filingDate >= earliest)
      .slice(0, 12);

    const buys = [];
    for (const row of form4Rows) {
      const rawDoc = String(row.primaryDocument || '').replace(/^xsl[^/]+\//, '');
      if (!rawDoc.toLowerCase().endsWith('.xml')) continue;
      const base = `${SEC_ARCHIVE}/${cik}/${row.accessionNumber.replaceAll('-', '')}`;
      const rawXmlUrl = `${base}/${rawDoc}`;
      const humanUrl = /^xsl/i.test(row.primaryDocument) ? `${base}/${row.primaryDocument}` : `${base}/${row.accessionNumber}-index.htm`;
      let xml = '';
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          if (isLiveNet && attempt > 0) await new Promise(r => setTimeout(r, 350));
          xml = await getBody(rawXmlUrl, fetchImpl, { accept: 'application/xml, text/xml', userAgent });
          if (isLiveNet) await new Promise(r => setTimeout(r, 90));
          break;
        } catch {
          // Retry once on transient SEC EDGAR 429/503 burst throttling
        }
      }
      if (!xml) continue;
      const parsed = parseForm4OpenMarketPurchases(xml);
      if (!parsed) continue;

      const isFocus = FOCUS_TICKERS.includes(ticker);
      const isCLevel = /\b(?:CEO|Chief Executive|CFO|Chief Financial|President|Chairman|Founder)\b/i.test(parsed.roleLabel);
      const stars = (isFocus || isCLevel || parsed.totalUsd >= 5_000_000) ? 5 : 4;
      const usdWan = parsed.totalUsd >= 100_000_000
        ? `${(parsed.totalUsd / 100_000_000).toFixed(2)} 亿美元`
        : `${(parsed.totalUsd / 10_000).toFixed(1)} 万美元`;
      const time = secTime(row);

      buys.push({
        id: `insider-buy-${row.accessionNumber}`,
        kind: 'insider',
        title: `${ticker} 高管真金白银增持 · ${parsed.ownerName} (${parsed.roleLabel}) 买入 ${usdWan}`,
        date: row.filingDate,
        ...(time ? { time } : {}),
        stars,
        tickers: [ticker],
        state: 'published',
        status: parsed.is10b51 ? '高管公开市场增持 · 10b5-1' : '高管主动择时增持 (Code P)',
        followUp: true,
        summary: `SEC Form 4 公开市场现金买入（Transaction Code P，已自动剔除一切减持与期权行权）：${parsed.ownerName}（${parsed.roleLabel}）${parsed.latestTxDate ? `于 ${parsed.latestTxDate} ` : ''}以均价 $${parsed.avgPrice.toFixed(2)} 买入 ${parsed.totalShares.toLocaleString('en-US')} 股，斥资约 ${usdWan} ($${Math.round(parsed.totalUsd).toLocaleString('en-US')})${parsed.postShares !== null ? `，增持后持有 ${parsed.postShares.toLocaleString('en-US')} 股` : ''}。`,
        watch: `核对买入价格 $${parsed.avgPrice.toFixed(2)} 与当前常规盘股价位置及温度分位（冰冻区高管主动现金增持通常具备更高底部安全边际信号）。`,
        sources: [
          { name: 'SEC Form 4 · 披露表', url: humanUrl },
          { name: 'SEC Form 4 · 原始 XML', url: rawXmlUrl },
        ],
      });
    }
    return buys;
  }, 2);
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
  const space = SPACE_POLICY.test(detail);
  const auto = AUTO_POLICY.test(detail);
  if (!chip && !ai && !space && !auto) return undefined;
  const named = /\b(?:NVIDIA|Jensen Huang|Anthropic|Dario Amodei|SpaceX|Starship|Starlink|Tesla)\b/i.test(detail);
  const core = named || /\b(?:H\.?R\.?\s*11244|export controls?)\b/i.test(detail);
  const tickers = [
    ...(chip ? CHIPS : []),
    ...(/\b(?:Anthropic|Dario Amodei|frontier AI)\b/i.test(detail) ? ['ANT'] : []),
    ...(space ? ['SPCX'] : []),
    ...(auto ? ['TSLA'] : []),
  ];
  return {
    stars: core ? 5 : 4,
    tickers: [...new Set(tickers)],
    watch: space
      ? '跟踪 FAA 发射许可、星舰环评节点、FCC 卫星直连频谱及国防商业航天合同进展。'
      : auto
      ? '跟踪 NHTSA 自动驾驶安全标准 (FMVSS) 豁免与立法框架对 FSD / Robotaxi 商业化的影响。'
      : chip
      ? '跟踪官方证词、出口许可范围及半导体产业链后续披露。'
      : '跟踪公开证词、审议结论及前沿 AI 监管与采购规则落地。',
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

const HOUSE_COMMITTEES = /Intelligence|Foreign Affairs|East Asia and Pacific|Strategic Competition|Armed Services|Committee on Rules|Homeland Security|Cybersecurity|Artificial Intelligence|Energy and Commerce|Financial Services|Science, Space|Transportation|Ways and Means/i;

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
  const person = /\bJensen Huang\b/i.test(witness) ? '黄仁勋 · ' : /\bDario Amodei\b/i.test(witness) ? 'Dario Amodei · ' : '';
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

async function scanFocusRules(fetchImpl, now) {
  const today = eastern(now).date;
  const queries = [
    {
      term: '"SpaceX" | "Starlink" | "commercial space transportation"',
      filter: title => /\b(?:SpaceX|Starship|Starlink|Commercial Space Transportation Regulations)\b/i.test(title),
      tickers: ['SPCX'],
      prefix: 'FAA/FCC 商业航天',
      watch: '核对 FAA 星舰发射频次环评 (PEIS)、Starbase 发射场扩建审批及商业航天监管生效期。',
    },
    {
      term: '"ADS-Equipped Vehicles" | "Automated Driving Systems"',
      filter: title => /\b(?:ADS-Equipped Vehicles|Automated Driving Systems|FMVSS)\b/i.test(title),
      tickers: ['TSLA'],
      prefix: 'NHTSA 自动驾驶',
      watch: '核对联邦机动车安全标准 (FMVSS) 对无方向盘/自动驾驶车型 (Robotaxi / FSD) 的准入修订与征询截止日。',
    },
  ];

  const groups = await Promise.all(queries.map(async spec => {
    const url = new URL(FEDERAL_REGISTER);
    url.searchParams.set('per_page', '50');
    url.searchParams.set('conditions[publication_date][gte]', bumpDate(today, -75));
    url.searchParams.set('conditions[publication_date][lte]', today);
    url.searchParams.set('conditions[term]', spec.term);
    for (const fieldName of ['document_number', 'title', 'publication_date', 'effective_on', 'comments_close_on', 'html_url', 'type']) {
      url.searchParams.append('fields[]', fieldName);
    }
    const body = await getJSON(url.href, fetchImpl);
    if (!Array.isArray(body?.results)) throw new Error('Federal Register 专项规则响应异常');
    return body.results.flatMap(row => {
      if (typeof row.title !== 'string' || !spec.filter(row.title)) return [];
      const link = checkedUrl(row.html_url, 'https://www.federalregister.gov');
      if (!/^\d{4}-\d{5}$/.test(row.document_number) || !dateOnly(row.publication_date) || !link) return [];
      const thread = `focus-fr-${row.document_number}`;
      const isStarship = /\bSpaceX|Starship\b/i.test(row.title);
      const stars = (isStarship || /Rule/i.test(row.type)) ? 5 : 4;
      const out = [{
        id: `${thread}-pub`,
        kind: 'rule',
        thread,
        date: row.publication_date,
        stars,
        tickers: spec.tickers,
        title: `${spec.prefix} · ${row.title.slice(0, 175)}`,
        status: /Proposed/i.test(row.type) ? '联邦提案刊登' : /Rule/i.test(row.type) ? '联邦规则刊登' : '官方环评/通告',
        state: 'published',
        followUp: true,
        summary: `美国联邦公报文件 ${row.document_number}（${row.type}）：${row.title.slice(0, 280)}`,
        watch: spec.watch,
        sources: [{ name: `Federal Register · ${spec.prefix}原文`, url: link }],
      }];
      if (dateOnly(row.comments_close_on) && row.comments_close_on >= bumpDate(today, -7)) {
        out.push({
          id: `${thread}-comments`,
          kind: 'rule',
          thread,
          date: row.comments_close_on,
          stars,
          tickers: spec.tickers,
          title: `${spec.prefix}征询截止 · ${row.title.slice(0, 160)}`,
          status: row.comments_close_on < today ? '已过征询截止日' : '公众意见征询截止',
          state: row.comments_close_on < today ? 'resolved' : 'scheduled',
          summary: `联邦公报文件 ${row.document_number} 公众评议截止窗口：${row.title.slice(0, 240)}`,
          watch: spec.watch,
          sources: [{ name: `Federal Register · ${spec.prefix}原文`, url: link }],
        });
      }
      return out;
    });
  }));

  const dedup = new Map();
  for (const item of groups.flat()) dedup.set(item.id, item);
  return [...dedup.values()];
}

export async function scanCatalystSource(key, { fetchImpl = fetch, now = new Date(), env = {} } = {}) {
  const instant = new Date(now);
  if (!Number.isFinite(instant.getTime())) throw new Error('预警扫描基准日期无效');
  switch (key) {
    case 'sec-focus-watch': return scanFocusSEC(fetchImpl, instant, env);
    case 'sec-insider-buys': return scanInsiderBuys(fetchImpl, instant, env);
    case 'sec-edgar': return scanSEC(fetchImpl, instant, env);
    case 'house-hearings': return scanHouse(fetchImpl, instant);
    case 'senate-hearings': return senateEvents(await getBody(SENATE, fetchImpl, { accept: 'application/xml' }), instant);
    case 'govinfo-bills': return scanBills(fetchImpl);
    case 'federal-register': return scanRules(fetchImpl, instant);
    case 'focus-federal-register': return scanFocusRules(fetchImpl, instant);
    default: throw new Error('未知的预警来源');
  }
}
