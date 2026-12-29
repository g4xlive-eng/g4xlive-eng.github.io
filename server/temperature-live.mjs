import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

export const SCORING_VERSION = 'regular-v2-20260905';
const LIVE_SOURCE = 'Yahoo Finance Chart（美股常规盘 09:30–16:00 ET 日线校验，排除盘前/盘后与休市）';
const ALPACA_SOURCE = 'Alpaca Markets IEX 官方常规盘日线（排除盘前/盘后）';

const HOLIDAYS = {
  '2024': ['01-01', '01-15', '02-19', '03-29', '05-27', '06-19', '07-04', '09-02', '11-28', '12-25'],
  '2025': ['01-01', '01-09', '01-20', '02-17', '04-18', '05-26', '06-19', '07-04', '09-01', '11-27', '12-25'],
  '2026': ['01-01', '01-19', '02-16', '04-03', '05-25', '06-19', '07-03', '09-07', '11-26', '12-25'],
  '2027': ['01-01', '01-18', '02-15', '03-26', '05-31', '06-18', '07-05', '09-06', '11-25', '12-24'],
  '2028': ['01-17', '02-21', '04-14', '05-29', '06-19', '07-04', '09-04', '11-23', '12-25'],
};
const EARLY_CLOSES = new Set([
  '2024-07-03', '2024-11-29', '2024-12-24',
  '2025-07-03', '2025-11-28', '2025-12-24',
  '2026-11-27', '2026-12-24',
  '2027-11-26',
  '2028-07-03', '2028-11-24',
]);

const TECHNICAL_FACTORS = [
  { id: 'weekReturn', nominalWeight: 0.25 },
  { id: 'monthReturn', nominalWeight: 0.20 },
  { id: 'relativeWeek', nominalWeight: 0.30 },
  { id: 'ma20Position', nominalWeight: 0.15 },
  { id: 'volumeParticipation', nominalWeight: 0.10 },
];

const clamp = v => Math.max(0, Math.min(100, v));
const avg = arr => (arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : null);
const round = (v, d = 2) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
const pctText = v => (v == null ? '缺失' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`);

const nyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function nyParts(date) {
  const parts = Object.fromEntries(nyFormatter.formatToParts(date).map(p => [p.type, p.value]));
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function shiftDate(dateKey, days) {
  const d = new Date(`${dateKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isUsTradingDate(dateKey) {
  const list = HOLIDAYS[dateKey.slice(0, 4)];
  if (!list || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const d = new Date(`${dateKey}T12:00:00Z`);
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== dateKey) return null;
  const wd = d.getUTCDay();
  return wd !== 0 && wd !== 6 && !list.includes(dateKey.slice(5));
}

export function getRegularSessionContext(now = new Date()) {
  const ny = nyParts(now);
  const closeMinutes = EARLY_CLOSES.has(ny.dateKey) ? 780 : 960;
  const todayTrading = isUsTradingDate(ny.dateKey);
  const isOpen = todayTrading === true && ny.minutes >= 570 && ny.minutes < closeMinutes;
  let expectedDate = todayTrading === true && ny.minutes >= 570 ? ny.dateKey : shiftDate(ny.dateKey, -1);
  for (let i = 0; i < 12 && expectedDate && isUsTradingDate(expectedDate) === false; i++) {
    expectedDate = shiftDate(expectedDate, -1);
  }
  if (!expectedDate || isUsTradingDate(expectedDate) !== true || todayTrading === null) expectedDate = null;
  return { dateKey: ny.dateKey, minutes: ny.minutes, closeMinutes, isOpen, expectedDate };
}

export function yahooSymbolFor(ticker) {
  if (ticker === 'BTC') return 'BTC-USD';
  if (ticker === '.SPX') return '^GSPC';
  if (ticker === '.VIX') return '^VIX';
  if (ticker === '.SOX') return '^SOX';
  if (ticker === '.KOSPI') return '^KS11';
  if (ticker === '.HSIADR') return '^HSI';
  if (ticker === 'USDJPY') return 'JPY=X';
  if (ticker === 'US10Y') return '^TNX';
  return ticker.replaceAll('.', '-');
}

export function parseYahooChartRegularPoints(chartResult, { includeIntraday = false, now = new Date(), enforceUsCalendar = true, minOpenMinutes = 570 } = {}) {
  if (!chartResult) return [];
  const timestamps = chartResult.timestamp || [];
  const quote = chartResult.indicators?.quote?.[0] || {};
  const closes = quote.close?.length ? quote.close : (chartResult.indicators?.adjclose?.[0]?.adjclose || []);
  const volumes = quote.volume || [];
  const raw = [];

  for (let i = 0; i < timestamps.length; i++) {
    const ts = timestamps[i];
    const close = closes[i];
    if (typeof close !== 'number' || !Number.isFinite(close) || close <= 0) continue;
    if (typeof ts !== 'number' || !Number.isFinite(ts) || ts * 1000 > now.getTime()) continue;
    const ny = nyParts(new Date(ts * 1000));
    const closeMin = EARLY_CLOSES.has(ny.dateKey) ? 780 : 960;
    if (enforceUsCalendar && (ny.minutes < minOpenMinutes || ny.minutes > closeMin + 15)) continue;
    const vol = volumes[i];
    raw.push({
      date: ny.dateKey,
      close,
      volume: typeof vol === 'number' && Number.isFinite(vol) && vol >= 0 ? vol : null,
    });
  }

  const metaPrice = chartResult.meta?.regularMarketPrice;
  const metaTime = chartResult.meta?.regularMarketTime;
  if (typeof metaPrice === 'number' && Number.isFinite(metaPrice) && metaPrice > 0 &&
      typeof metaTime === 'number' && Number.isFinite(metaTime) && metaTime * 1000 <= now.getTime()) {
    const ny = nyParts(new Date(metaTime * 1000));
    const closeMin = EARLY_CLOSES.has(ny.dateKey) ? 780 : 960;
    const okRegular = !enforceUsCalendar || (isUsTradingDate(ny.dateKey) !== false && ny.minutes >= minOpenMinutes && ny.minutes <= closeMin + 20);
    if (okRegular) {
      const vol = chartResult.meta?.regularMarketVolume;
      const mp = {
        date: ny.dateKey,
        close: metaPrice,
        volume: typeof vol === 'number' && Number.isFinite(vol) && vol >= 0 ? vol : null,
      };
      const last = raw.at(-1);
      if (!last || mp.date > last.date) raw.push(mp);
      else if (mp.date === last.date) raw[raw.length - 1] = { ...mp, volume: mp.volume ?? last.volume ?? null };
    }
  }

  const session = getRegularSessionContext(now);
  const byDate = new Map();
  for (const p of raw) {
    if (p.date > session.dateKey) continue;
    if (enforceUsCalendar && isUsTradingDate(p.date) === false) continue;
    if (enforceUsCalendar && p.date === session.dateKey && (session.expectedDate !== session.dateKey || (session.isOpen && !includeIntraday))) {
      continue;
    }
    byDate.set(p.date, p);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function returnFor(points, sessions) {
  if (points.length <= sessions) return null;
  const current = points.at(-1)?.close;
  const base = points.at(-(sessions + 1))?.close;
  return current && base ? ((current / base) - 1) * 100 : null;
}

export function volumeRatioFor(points) {
  const recent = points.slice(-5).filter(p => p.volume !== null).map(p => p.volume);
  const prior = points.slice(-25, -5).filter(p => p.volume !== null).map(p => p.volume);
  const rAvg = avg(recent);
  const pAvg = avg(prior);
  return recent.length === 5 && prior.length >= 15 && rAvg !== null && pAvg ? rAvg / pAvg : null;
}

export function computeTechnicalScore(points, marketPoints) {
  const week = returnFor(points, 5);
  const month = returnFor(points, 20);
  const stockByDate = new Map(points.map(p => [p.date, p]));
  const commonMarket = marketPoints.filter(p => stockByDate.has(p.date));
  const commonStock = commonMarket.map(p => stockByDate.get(p.date));
  const marketWeek = returnFor(commonMarket, 5);
  const stockWeek = returnFor(commonStock, 5);
  const relative = stockWeek !== null && marketWeek !== null ? stockWeek - marketWeek : null;
  const ratio = volumeRatioFor(points);
  const last = points.at(-1)?.close;
  const avg20 = points.length >= 20 ? avg(points.slice(-20).map(p => p.close)) : null;

  const rawValues = {
    weekReturn: { value: week === null ? null : clamp(50 + week * 4), rawInputs: { weekReturnPct: week } },
    monthReturn: { value: month === null ? null : clamp(50 + month * 2), rawInputs: { monthReturnPct: month } },
    relativeWeek: {
      value: relative === null ? null : clamp(50 + relative * 5),
      rawInputs: { stockWeekReturnPct: stockWeek, marketWeekReturnPct: marketWeek, relativeWeekPct: relative },
    },
    ma20Position: {
      value: last === undefined || avg20 === null ? null : last >= avg20 ? 65 : 35,
      rawInputs: { lastClose: last ?? null, average20Close: avg20 },
    },
    volumeParticipation: {
      value: ratio === null || week === null ? null : clamp(50 + (week >= 0 ? 1 : -1) * (ratio - 1) * 20),
      rawInputs: { volumeRatio: ratio, weekDirection: week === null ? null : week >= 0 ? 1 : -1 },
    },
  };

  const active = TECHNICAL_FACTORS
    .map(def => (rawValues[def.id].value === null ? null : { value: rawValues[def.id].value, weight: def.nominalWeight }))
    .filter(Boolean);
  const totalWeight = active.reduce((s, item) => s + item.weight, 0);
  const score = totalWeight ? active.reduce((s, item) => s + item.value * item.weight, 0) / totalWeight : null;

  const breakdown = {
    score,
    availableWeight: totalWeight,
    factors: TECHNICAL_FACTORS.map(def => {
      const item = rawValues[def.id];
      const ok = item.value !== null && totalWeight > 0;
      return {
        id: def.id,
        rawInputs: item.rawInputs,
        normalizedScore: item.value,
        nominalWeight: def.nominalWeight,
        effectiveWeight: ok ? def.nominalWeight / totalWeight : 0,
        weightedContribution: ok ? (item.value * def.nominalWeight) / totalWeight : null,
      };
    }),
    missingFactorIds: TECHNICAL_FACTORS.filter(def => rawValues[def.id].value === null).map(def => def.id),
  };

  return {
    score,
    breakdown,
    week,
    month,
    relative,
    ratio,
    above20: last === undefined || avg20 === null ? null : last >= avg20,
  };
}

function directionFor(current, previous) {
  if (current === null || previous === null || Math.abs(current - previous) < 3) return 'flat';
  return current > previous ? 'up' : 'down';
}

function researchReadyForThaw(analysis) {
  if (!analysis) return false;
  const verified = key =>
    analysis[key] &&
    analysis[key].methodology !== '数据缺失' &&
    analysis[key].methodology !== '代理推断' &&
    analysis[key].confidence !== '低' &&
    !analysis[key].expired;
  return (
    verified('fundamentals') &&
    ['改善', '稳定'].includes(analysis.fundamentals.state) &&
    verified('expectations') &&
    ['上修', '稳定', '停止下修', '上升', '改善'].includes(analysis.expectations.state) &&
    verified('eventResponse') &&
    ['改善', '强韧性', '强奖励'].includes(analysis.eventResponse.state) &&
    analysis.crowding &&
    ['低', '低关注', '无人问津'].includes(analysis.crowding.state) &&
    analysis.crowding.methodology !== '数据缺失'
  );
}

export function computePriceStage(score, move, analysis) {
  if (score === null) return { stage: '冰冻', note: '行情不足，阶段未确认' };
  if (score < 45 && move === 'up') {
    return researchReadyForThaw(analysis)
      ? { stage: '融冰' }
      : { stage: '冰冻', note: '技术回暖；基本面、预期和事件证据尚不足以确认融冰' };
  }
  if (move === 'down' && score >= 40) return { stage: '降温' };
  if (score >= 80) return { stage: '过热', note: '仅行情热度；拥挤和估值风险需另行核验' };
  if (score >= 65) return { stage: '趋势' };
  if (score >= 45 && move === 'up') return { stage: '升温' };
  return { stage: score < 35 ? '冰冻' : '降温' };
}

function buildRollingHistory(points, marketPoints, sourceLabel, windowSessions = 25) {
  if (points.length < 7) return undefined;
  const startIdx = Math.max(6, points.length - windowSessions);
  const historyPoints = [];
  for (let idx = startIdx; idx < points.length; idx++) {
    const sub = points.slice(0, idx + 1);
    const subDate = sub.at(-1).date;
    const subMarket = marketPoints.filter(m => m.date <= subDate);
    const calc = computeTechnicalScore(sub, subMarket);
    historyPoints.push({
      date: subDate,
      score: calc.score === null ? null : round(calc.score, 0),
    });
  }
  if (!historyPoints.length) return undefined;
  return {
    scoringVersion: SCORING_VERSION,
    method: 'recomputed',
    source: sourceLabel,
    note: '基于最新常规盘日线按统一五因子公式回算。',
    points: historyPoints,
  };
}

function proxyExpectations(calc, asOf, sourceLabel) {
  const state =
    calc.relative === null
      ? '待分析'
      : calc.relative >= 3
      ? '市场隐含预期升温'
      : calc.relative <= -3
      ? '市场隐含预期降温'
      : '市场隐含预期稳定';
  return {
    state,
    confidence: calc.relative === null ? '低' : '中',
    evidence:
      calc.relative === null
        ? ['相对行情不足，无法形成预期代理。']
        : [`五日相对 SPY 表现为 ${pctText(calc.relative)}。`, '该结论是价格隐含预期代理，不是分析师一致预期的直接读取。'],
    source: [sourceLabel],
    asOf,
    methodology: calc.relative === null ? '数据缺失' : '代理推断',
  };
}

function proxyCrowding(calc, asOf, sourceLabel) {
  const state =
    calc.score === null
      ? '待分析'
      : calc.week !== null && calc.week <= -5
      ? '价格走弱，仓位待核验'
      : calc.ratio === null
      ? calc.score >= 80 && (calc.week ?? 0) >= 8
        ? '热度高，仓位待核验'
        : calc.score <= 30
        ? '低关注代理'
        : '拥挤度待补充'
      : calc.score >= 75 && calc.ratio >= 1.2
      ? '交易热度高，仓位待核验'
      : calc.score <= 30 && calc.ratio < 0.8
      ? '低关注代理'
      : '仓位待核验';
  return {
    state,
    confidence: calc.ratio === null ? '低' : '中',
    evidence: [`五日收益 ${pctText(calc.week)}，成交量比 ${calc.ratio?.toFixed(2) ?? '缺失'}。`, '尚未包含完整机构持仓、期权持仓与最新空头数据。'],
    source: [sourceLabel],
    asOf,
    methodology: '代理推断',
  };
}

async function fetchYahooTickerPoints(ticker, assetType, { fetchImpl = fetch, now = new Date(), includeIntraday = false } = {}) {
  const symbol = yahooSymbolFor(ticker);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=6mo&interval=1d`;
  const enforceUsCalendar = assetType === '股票' || assetType === 'ETF' || ['.SPX', '.VIX', '.SOX'].includes(ticker);
  const minOpenMinutes = ticker === '.VIX' ? 180 : 570;
  let lastErr = 'Yahoo Chart 请求失败';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchImpl(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) ICMFResearchWorkbench/4.0',
        },
        signal: AbortSignal.timeout(9000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const chart = json?.chart?.result?.[0];
      const points = parseYahooChartRegularPoints(chart, { includeIntraday, now, enforceUsCalendar, minOpenMinutes });
      if (!points.length) throw new Error('无有效常规盘日线');
      return points;
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
      if (attempt === 0) await new Promise(r => setTimeout(r, 250));
    }
  }
  throw new Error(lastErr);
}

async function concurrentRun(items, concurrency, fn) {
  let idx = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      await fn(items[current], current);
    }
  });
  await Promise.all(workers);
}

export function extractSignificantTemperatureMovers(snapshot, limit = 12) {
  if (!snapshot?.stocks) return [];
  return snapshot.stocks
    .filter(s => s.temperature !== null && (s.assetType === '股票' || s.assetType === 'ETF'))
    .map(s => {
      const delta = s.previousTemperature != null ? s.temperature - s.previousTemperature : 0;
      const dayMove = s.dayReturn ?? 0;
      const focusBoost = ['ANT', 'SPCX', 'TSLA'].includes(s.ticker) ? 8 : 0;
      const significance = Math.abs(delta) * 1.4 + Math.abs(dayMove) * 1.8 + (s.stage === '过热' || s.stage === '融冰' ? 6 : 0) + focusBoost;
      return {
        ticker: s.ticker,
        name: s.name,
        sectorName: s.sectorName,
        temperature: s.temperature,
        previousTemperature: s.previousTemperature,
        delta: round(delta, 1),
        stage: s.stage,
        direction: s.direction,
        dayReturn: s.dayReturn,
        weekReturn: s.weekReturn,
        relativeWeek: s.relativeWeek,
        asOf: s.asOf,
        riskGate: s.riskGate,
        significance,
      };
    })
    .filter(m => ['ANT', 'SPCX', 'TSLA'].includes(m.ticker) || Math.abs(m.delta ?? 0) >= 5 || Math.abs(m.dayReturn ?? 0) >= 3 || m.temperature >= 82 || m.temperature <= 28)
    .sort((a, b) => b.significance - a.significance)
    .slice(0, limit);
}

function buildFocusStockSeed(ticker, name, sectorId, sectorName) {
  const emptyDim = (note) => ({
    state: '待分析',
    confidence: '中',
    evidence: [note],
    source: ['SEC EDGAR 官方披露与常规盘行情'],
    asOf: '2026-12-10',
    methodology: '系统分析',
  });
  return {
    ticker,
    name,
    sectorId,
    sectorName,
    assetType: '股票',
    scanScope: 'active',
    holding: false,
    favorite: true,
    priority: 1,
    asOf: '2026-12-10',
    price: 0,
    dayReturn: null,
    weekReturn: null,
    monthReturn: null,
    relativeWeek: null,
    volumeRatio: null,
    above20DayAverage: null,
    temperature: null,
    previousTemperature: null,
    previousWeekReturn: null,
    direction: 'flat',
    stage: '降温',
    confidence: '中',
    reasons: ['等待常规盘日线同步'],
    riskGate: 'yellow',
    riskVerification: 'pending',
    riskReasons: ['重点关注标的：结合 SEC 8-K、Form 4 高管增持与锁定期条款独立核验风险。'],
    analysis: {
      fundamentals: emptyDim('以 SEC 正式招股书 / 10-Q / 8-K 披露的企业营收、现金流与算力/研发资本开支为准。'),
      expectations: emptyDim('价格隐含预期由常规盘相对强弱代理，不编造一致预期。'),
      crowding: emptyDim('结合上市流通盘比例、成交量比与锁定期节点核验拥挤度。'),
      relativeStrength: emptyDim('按常规盘五日相对 SPY 表现计算。'),
      eventResponse: emptyDim('结合最新 SEC 8-K 与高管公开市场增持 (Form 4 Code P) 观察事件后T+1/T+3反馈。'),
      priceReward: emptyDim('温度描述当前价格冷热状态，不替代估值赔率计算。'),
    },
  };
}

function ensureFocusStocks(snapshot) {
  const stocks = [...(snapshot.stocks || [])];
  if (!stocks.some(s => s.ticker === 'ANT')) {
    stocks.unshift(buildFocusStockSeed('ANT', 'Anthropic', 'software', '软件与云计算'));
  }
  const normalized = stocks.map(s => {
    const { priceLevelEvidence: _ple, ...cleanStock } = s;
    if (cleanStock.ticker === 'ANT') {
      return { ...cleanStock, name: 'Anthropic', sectorId: 'software', sectorName: '软件与云计算', scanScope: 'active', favorite: true, priority: 1 };
    }
    if (cleanStock.ticker === 'SPCX') {
      return { ...cleanStock, name: 'SpaceX', sectorId: 'ai-infra', sectorName: 'AI 基础设施与电力', scanScope: 'active', favorite: true, priority: 1 };
    }
    if (cleanStock.ticker === 'TSLA') {
      return { ...cleanStock, name: '特斯拉', scanScope: 'active', favorite: true, priority: 1 };
    }
    return cleanStock;
  });
  const { priceLevelBenchmarkEvidence: _plbe, ...restSnapshot } = snapshot;
  return {
    ...restSnapshot,
    inventoryTotal: Math.max(restSnapshot.inventoryTotal || normalized.length, normalized.length),
    stocks: normalized,
  };
}

export function createLiveTemperatureEngine({ baselinePath, initialBaseline = null } = {}) {
  let memorySnapshot = initialBaseline ? ensureFocusStocks(initialBaseline) : null;
  let inFlight = null;
  let lastHistories = null;
  let lastSourceLabel = LIVE_SOURCE;

  async function loadBaseline() {
    if (initialBaseline) return ensureFocusStocks(structuredClone(initialBaseline));
    const raw = await readFile(baselinePath, 'utf8');
    return ensureFocusStocks(JSON.parse(raw));
  }

  async function readSnapshot(env = {}) {
    if (env.DB) {
      const row = await env.DB.prepare('SELECT payload FROM icmf_temperature_snapshots WHERE id = ?').bind('latest').first();
      if (row?.payload) return ensureFocusStocks(JSON.parse(row.payload));
    }
    if (memorySnapshot) return memorySnapshot;
    memorySnapshot = await loadBaseline();
    return memorySnapshot;
  }

  async function saveSnapshot(env = {}, snapshot) {
    const clean = ensureFocusStocks(snapshot);
    memorySnapshot = clean;
    if (env.DB) {
      await env.DB.prepare(`
        INSERT INTO icmf_temperature_snapshots (id, payload, updated_at) VALUES ('latest', ?, ?)
        ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
      `).bind(JSON.stringify(clean), clean.generatedAt).run();
    }
  }

  async function refresh(env = {}, options = {}) {
    if (inFlight) return inFlight;
    inFlight = (async () => {
      const now = options.now ? new Date(options.now) : new Date();
      const fetchImpl = options.fetchImpl || fetch;
      const includeIntraday = Boolean(options.includeIntraday);
      const scope = options.scope || 'all'; // 'all' | 'active' | 'priority'
      const current = await readSnapshot(env);
      const sourceLabel = env.ALPACA_API_KEY_ID ? ALPACA_SOURCE : LIVE_SOURCE;

      const envTickers = ['SPY', 'QQQ', 'IWM', 'RSP'];
      const sectorBenchmarks = current.sectors.map(s => s.benchmark);
      const targetStocks = current.stocks.filter(s => {
        if (scope === 'priority') return s.favorite || s.holding || s.priority === 1 || s.priority === '高' || s.scanScope === 'reference';
        if (scope === 'active') return s.scanScope === 'active' || s.scanScope === 'reference';
        return true;
      });

      const assetTypes = new Map();
      for (const t of envTickers) assetTypes.set(t, 'ETF');
      for (const b of sectorBenchmarks) assetTypes.set(b, 'ETF');
      for (const s of current.stocks) assetTypes.set(s.ticker, s.assetType);

      const tickersToFetch = [...new Set([...envTickers, ...sectorBenchmarks, ...targetStocks.map(s => s.ticker)])];
      const histories = new Map();
      const failures = [];

      await concurrentRun(tickersToFetch, 10, async ticker => {
        try {
          const pts = await fetchYahooTickerPoints(ticker, assetTypes.get(ticker) || '股票', {
            fetchImpl,
            now,
            includeIntraday,
          });
          histories.set(ticker, pts);
        } catch (err) {
          failures.push({
            ticker,
            reason: err instanceof Error ? err.message : String(err),
          });
        }
      });

      const spyPoints = histories.get('SPY');
      if (!spyPoints || spyPoints.length < 21) {
        throw new Error('基准 SPY 常规盘历史不足 21 个交易日，已中止重算并保留上一版核验快照');
      }

      const targetTickerSet = new Set(targetStocks.map(s => s.ticker));
      const nextStocks = current.stocks.map(stock => {
        if (!targetTickerSet.has(stock.ticker)) return stock;
        const pts = histories.get(stock.ticker);
        if (!pts || pts.length < 6) return stock;
        const calc = computeTechnicalScore(pts, spyPoints);
        const prevCalc = computeTechnicalScore(pts.slice(0, -1), spyPoints.slice(0, -1));
        const temp = round(calc.score, 0);
        const prevTemp = round(prevCalc.score, 0);
        const move = directionFor(temp, prevTemp);
        const asOf = pts.at(-1).date;
        const analysis = {
          ...stock.analysis,
          expectations: proxyExpectations(calc, asOf, sourceLabel),
          crowding: proxyCrowding(calc, asOf, sourceLabel),
          relativeStrength: {
            state: calc.relative === null ? '待分析' : calc.relative > 1 ? '上升' : calc.relative < -1 ? '下降' : '稳定',
            confidence: calc.relative === null ? '低' : '高',
            evidence: [`五日收益 ${pctText(calc.week)}，相对 SPY ${pctText(calc.relative)}。`],
            source: [sourceLabel],
            asOf,
            methodology: calc.relative === null ? '数据缺失' : '事实',
          },
        };
        const phase = computePriceStage(temp, move, analysis);
        const history = buildRollingHistory(pts, spyPoints, sourceLabel, 25) || stock.history;
        return {
          ...stock,
          asOf,
          price: round(pts.at(-1).close, 2) ?? pts.at(-1).close,
          dayReturn: round(returnFor(pts, 1)),
          weekReturn: round(calc.week),
          monthReturn: round(calc.month),
          relativeWeek: round(calc.relative),
          volumeRatio: round(calc.ratio),
          above20DayAverage: calc.above20,
          temperature: temp,
          previousTemperature: prevTemp,
          previousWeekReturn: round(prevCalc.week),
          direction: move,
          stage: phase.stage,
          stageNote: phase.note,
          reasons: [
            `五日 ${pctText(calc.week)}，二十日 ${pctText(calc.month)}`,
            `相对 SPY 五日 ${pctText(calc.relative)}`,
            `近五日成交量 / 前20日 ${calc.ratio?.toFixed(2) ?? '缺失'}`,
          ],
          analysis,
          scoreBreakdown: calc.breakdown,
          history,
          historyNotice: undefined,
        };
      });

      const nextSectors = current.sectors.map(sector => {
        const pts = histories.get(sector.benchmark);
        if (!pts || pts.length < 6) return sector;
        const calc = computeTechnicalScore(pts, spyPoints);
        const prevCalc = computeTechnicalScore(pts.slice(0, -1), spyPoints.slice(0, -1));
        const asOf = pts.at(-1).date;
        const members = nextStocks.filter(
          s => s.sectorId === sector.id && s.assetType === '股票' && s.scanScope === 'active' && s.asOf === asOf && s.weekReturn !== null
        );
        const breadth = members.length ? (members.filter(s => s.weekReturn > 0).length / members.length) * 100 : null;
        const prevMembers = members.filter(s => s.previousWeekReturn != null);
        const prevBreadth =
          members.length && prevMembers.length === members.length
            ? (prevMembers.filter(s => s.previousWeekReturn > 0).length / members.length) * 100
            : null;
        const combine = (b, br) => (b === null ? null : br === null ? b : b * 0.75 + br * 0.25);
        const combined = round(combine(calc.score, breadth), 0);
        const prevCombined = round(breadth !== null && prevBreadth === null ? null : combine(prevCalc.score, prevBreadth), 0);
        const move = directionFor(combined, prevCombined);
        const phase = computePriceStage(combined, move);
        const history = buildRollingHistory(pts, spyPoints, sourceLabel, 25) || sector.history;
        return {
          ...sector,
          asOf,
          price: pts.at(-1).close,
          weekReturn: round(calc.week),
          monthReturn: round(calc.month),
          relativeWeek: round(calc.relative),
          breadth: round(breadth, 0),
          volumeRatio: round(calc.ratio),
          score: combined,
          previousScore: prevCombined,
          benchmarkScore: calc.score,
          previousBenchmarkScore: prevCalc.score,
          direction: move,
          stage: phase.stage,
          memberCount: members.length,
          breadthTickers: members.map(s => s.ticker),
          summary: `${sector.benchmark} 五日 ${pctText(calc.week)}，相对 SPY ${pctText(calc.relative)}；普通股票样本 ${members.length} 只，上涨 ${breadth === null ? '缺失' : `${Math.round(breadth)}%`}。`,
          source: sourceLabel,
          history,
        };
      });

      const envDefs = [
        { ticker: 'SPY', name: '标普 500' },
        { ticker: 'QQQ', name: '纳斯达克 100' },
        { ticker: 'IWM', name: '罗素 2000' },
        { ticker: 'RSP', name: '标普等权' },
      ];
      const benchmarks = envDefs
        .filter(d => histories.has(d.ticker))
        .map(d => {
          const pts = histories.get(d.ticker);
          return { ...d, weekReturn: round(returnFor(pts, 5)), monthReturn: round(returnFor(pts, 20)) };
        });
      const envScores = envDefs
        .filter(d => histories.has(d.ticker))
        .map(d => computeTechnicalScore(histories.get(d.ticker), spyPoints).score)
        .filter(v => v !== null);
      const prevEnvScores = envDefs
        .filter(d => histories.has(d.ticker))
        .map(d => computeTechnicalScore(histories.get(d.ticker).slice(0, -1), spyPoints.slice(0, -1)).score)
        .filter(v => v !== null);
      const envScore = round(avg(envScores), 0);
      const prevEnvScore = round(avg(prevEnvScores), 0);
      const envMove = directionFor(envScore, prevEnvScore);
      const envAsOf = spyPoints.at(-1).date;

      // Rolling environment history across trailing 25 dates of SPY
      const envStart = Math.max(6, spyPoints.length - 25);
      const envHistPoints = [];
      for (let i = envStart; i < spyPoints.length; i++) {
        const dt = spyPoints[i].date;
        const subSpy = spyPoints.slice(0, i + 1);
        const dayScores = envDefs
          .filter(d => histories.has(d.ticker))
          .map(d => computeTechnicalScore(histories.get(d.ticker).filter(p => p.date <= dt), subSpy).score)
          .filter(v => v !== null);
        envHistPoints.push({ date: dt, score: dayScores.length ? round(avg(dayScores), 0) : null });
      }

      const nextSnapshot = ensureFocusStocks({
        ...current,
        scoringVersion: SCORING_VERSION,
        inventoryTotal: nextStocks.length,
        generatedAt: now.toISOString(),
        analysisAsOf: envAsOf,
        isIntraday: includeIntraday && getRegularSessionContext(now).isOpen,
        provider: sourceLabel,
        policy: 'COMPLETED_REGULAR_SESSION_ONLY',
        environment: {
          ...current.environment,
          asOf: envAsOf,
          score: envScore,
          previousScore: prevEnvScore,
          direction: envMove,
          stage: computePriceStage(envScore, envMove).stage,
          summary: `SPY 五日 ${pctText(benchmarks.find(b => b.ticker === 'SPY')?.weekReturn ?? null)}，QQQ 五日 ${pctText(benchmarks.find(b => b.ticker === 'QQQ')?.weekReturn ?? null)}，IWM 五日 ${pctText(benchmarks.find(b => b.ticker === 'IWM')?.weekReturn ?? null)}。`,
          benchmarks,
          history: {
            scoringVersion: SCORING_VERSION,
            method: 'recomputed',
            source: sourceLabel,
            note: '基于四大宽基常规盘日线均值回算。',
            points: envHistPoints,
          },
          historyNotice: undefined,
        },
        sectors: nextSectors,
        stocks: nextStocks,
        failures,
        cloudPublication: {
          publishedAt: now.toISOString(),
          notice: `云端服务端已直连常规盘日线重算（更新范围：${scope === 'all' ? `全部 ${nextStocks.length} 项资产` : scope}，成功 ${tickersToFetch.length - failures.length}/${tickersToFetch.length}）。`,
        },
      });

      lastHistories = histories;
      lastSourceLabel = sourceLabel;
      await saveSnapshot(env, nextSnapshot);
      return nextSnapshot;
    })();

    try {
      return await inFlight;
    } finally {
      inFlight = null;
    }
  }

  function completedCloseDate(now = new Date()) {
    const session = getRegularSessionContext(now);
    if (!session.expectedDate) return null;
    if (isUsTradingDate(session.dateKey) === true && session.minutes < session.closeMinutes) {
      let prev = shiftDate(session.dateKey, -1);
      for (let i = 0; i < 14; i++) {
        const trading = isUsTradingDate(prev);
        if (trading === null) return null;
        if (trading === true) return prev;
        prev = shiftDate(prev, -1);
      }
      return null;
    }
    return session.expectedDate;
  }

  function syncReviewArchives(existingBundle, { now = new Date() } = {}) {
    if (!existingBundle || existingBundle.schemaVersion !== 1 || !Array.isArray(existingBundle.archives)) {
      return existingBundle;
    }
    const spyPoints = lastHistories?.get('SPY');
    if (!spyPoints || spyPoints.length < 21) return existingBundle;

    const completedClose = completedCloseDate(now);
    if (!completedClose) return existingBundle;

    const session = getRegularSessionContext(now);
    const existingDates = new Set(existingBundle.archives.map(a => a.snapshot?.analysisAsOf).filter(Boolean));
    const tickers = [...lastHistories.keys()];
    const appended = [];

    for (let spyIdx = 20; spyIdx < spyPoints.length; spyIdx++) {
      const dt = spyPoints[spyIdx].date;
      if (dt > completedClose || existingDates.has(dt) || isUsTradingDate(dt) !== true) continue;
      const subSpy = spyPoints.slice(0, spyIdx + 1);
      const stocks = [];
      for (const ticker of tickers) {
        const pts = lastHistories.get(ticker);
        if (!pts || !pts.length) continue;
        const idx = pts.findIndex(p => p.date === dt);
        if (idx < 0) continue;
        const pt = pts[idx];
        const subPts = pts.slice(0, idx + 1);
        const calc = subPts.length >= 6 ? computeTechnicalScore(subPts, subSpy) : { score: null };
        stocks.push({
          ticker,
          asOf: dt,
          price: round(pt.close, 2) ?? pt.close,
          temperature: calc.score === null ? null : round(calc.score, 0),
        });
      }
      if (!stocks.some(s => s.ticker === 'SPY' && s.asOf === dt)) continue;
      const generatedAt = dt < session.dateKey ? `${dt}T21:30:00.000Z` : now.toISOString();
      const snapshot = {
        analysisAsOf: dt,
        generatedAt,
        scoringVersion: SCORING_VERSION,
        provider: lastSourceLabel,
        policy: 'COMPLETED_REGULAR_SESSION_ONLY',
        isIntraday: false,
        stocks,
        sectors: [],
      };
      const sourceDigest = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
      appended.push({
        archiveVersion: 1,
        scoringVersion: SCORING_VERSION,
        archiveId: `auto-regular-${dt}`,
        sourceDigest,
        snapshot,
      });
      existingDates.add(dt);
    }

    if (!appended.length) return existingBundle;
    const archives = [...existingBundle.archives, ...appended].sort((a, b) =>
      a.snapshot.analysisAsOf.localeCompare(b.snapshot.analysisAsOf) ||
      a.snapshot.generatedAt.localeCompare(b.snapshot.generatedAt)
    );
    const dates = [...new Set(archives.map(a => a.snapshot.analysisAsOf))].sort();
    return {
      schemaVersion: 1,
      exportedAt: now.toISOString(),
      sourceArchiveCount: archives.length,
      dates,
      archives,
    };
  }

  function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  async function handle(request, env = {}) {
    const url = new URL(request.url);
    if (url.pathname === '/api/temperature') {
      if (request.method !== 'GET') return jsonResponse({ error: 'Method not allowed' }, 405);
      return jsonResponse(await readSnapshot(env));
    }
    if (url.pathname === '/api/temperature/refresh') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) return jsonResponse({ error: '刷新必须从本站发起' }, 403);
      let body = {};
      try {
        const text = await request.text();
        if (text) body = JSON.parse(text);
      } catch { /* default options */ }
      try {
        const updated = await refresh(env, {
          scope: ['all', 'active', 'priority'].includes(body.scope) ? body.scope : 'all',
          includeIntraday: Boolean(body.includeIntraday),
        });
        return jsonResponse(updated);
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : '常规盘行情同步失败，已保留原快照' }, 502);
      }
    }
    return null;
  }

  return { readSnapshot, refresh, syncReviewArchives, handle };
}
