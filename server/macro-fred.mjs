// Official St. Louis Fed (FRED) macroeconomic actuals, priors, and marginal deltas.
// Never fabricates consensus estimates; clearly separates official actuals & revisions.

export const FRED_SERIES_DEFINITIONS = [
  {
    id: 'CPIAUCSL',
    name: '美国 CPI 同比通胀率',
    category: 'inflation',
    transform: 'yoy_pct',
    unit: '%',
    stars: 5,
    frequency: '月度',
    url: 'https://fred.stlouisfed.org/series/CPIAUCSL',
    impactNote: '整体通胀锚；实际同比反弹超前值通常压制降息预期与长久期科技估值。',
  },
  {
    id: 'CPILFESL',
    name: '美国核心 CPI 同比',
    category: 'inflation',
    transform: 'yoy_pct',
    unit: '%',
    stars: 5,
    frequency: '月度',
    url: 'https://fred.stlouisfed.org/series/CPILFESL',
    impactNote: '剔除食品与能源粘性通胀；美联储观察服务通胀韧性的核心参考。',
  },
  {
    id: 'PCEPILFE',
    name: '美国核心 PCE 同比（美联储首选）',
    category: 'inflation',
    transform: 'yoy_pct',
    unit: '%',
    stars: 5,
    frequency: '月度',
    url: 'https://fred.stlouisfed.org/series/PCEPILFE',
    impactNote: 'FOMC 2% 通胀目标直接挂钩口径，决定中期利率路径。',
  },
  {
    id: 'PAYEMS',
    name: '美国非农就业月度新增',
    category: 'labor',
    transform: 'mom_diff',
    unit: '千人',
    stars: 5,
    frequency: '月度',
    url: 'https://fred.stlouisfed.org/series/PAYEMS',
    impactNote: '总非农人数环比变化；骤降触发衰退交易，过热引发紧缩担忧。',
  },
  {
    id: 'UNRATE',
    name: '美国失业率（U-3）',
    category: 'labor',
    transform: 'level',
    unit: '%',
    stars: 5,
    frequency: '月度',
    url: 'https://fred.stlouisfed.org/series/UNRATE',
    impactNote: '萨姆规则与劳动力市场拐点核心观测项。',
  },
  {
    id: 'ICSA',
    name: '初请失业金人数（周度高频）',
    category: 'labor',
    transform: 'level_thousands',
    unit: '千人',
    stars: 4,
    frequency: '周度',
    url: 'https://fred.stlouisfed.org/series/ICSA',
    impactNote: '每周四美东 08:30 高频就业风向标，连续跳升预示裁员扩散。',
  },
  {
    id: 'DFF',
    name: '联邦基金有效利率',
    category: 'rates',
    transform: 'level',
    unit: '%',
    stars: 5,
    frequency: '日度',
    url: 'https://fred.stlouisfed.org/series/DFF',
    impactNote: '美元短端资金成本基准。',
  },
  {
    id: 'DGS10',
    name: '10年期美债基准收益率',
    category: 'rates',
    transform: 'level_bp_delta',
    unit: '%',
    stars: 5,
    frequency: '日度',
    url: 'https://fred.stlouisfed.org/series/DGS10',
    impactNote: '全球风险资产与美股成长股折现率锚；单周急升超 15bp 易引发估值杀。',
  },
  {
    id: 'T10Y2Y',
    name: '10Y–2Y 美债期限利差',
    category: 'rates',
    transform: 'level_bp_delta',
    unit: '%',
    stars: 4,
    frequency: '日度',
    url: 'https://fred.stlouisfed.org/series/T10Y2Y',
    impactNote: '收益率曲线斜率；倒挂结束后的陡峭化阶段需结合就业区分软着陆或衰退。',
  },
  {
    id: 'VIXCLS',
    name: 'CBOE VIX 标普隐含波动率',
    category: 'volatility',
    transform: 'level',
    unit: '点',
    stars: 4,
    frequency: '日度',
    url: 'https://fred.stlouisfed.org/series/VIXCLS',
    impactNote: '机构期权对冲成本与恐慌温度计；突破 22–25 进入高波动防御区。',
  },
];

const TWO_HOURS = 2 * 60 * 60 * 1000;
const round = (v, d = 2) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);

export function parseFredCsv(csvText) {
  const lines = String(csvText || '').trim().split(/\r?\n/);
  if (lines.length < 2 || !/DATE|observation_date/i.test(lines[0])) {
    throw new Error('FRED CSV 表头格式异常');
  }
  const obs = [];
  for (let i = 1; i < lines.length; i++) {
    const [date, rawVal] = lines[i].split(',');
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) continue;
    if (!rawVal || rawVal.trim() === '.' || rawVal.trim() === '') continue;
    const value = Number(rawVal.trim());
    if (Number.isFinite(value)) obs.push({ date: date.trim(), value });
  }
  if (!obs.length) throw new Error('FRED 序列无有效观测值');
  return obs;
}

export function computeMacroMetric(def, observations, fetchedAt) {
  const n = observations.length;
  if (n < 2) throw new Error(`序列 ${def.id} 观测点不足`);
  const latestRaw = observations[n - 1];
  const priorRaw = observations[n - 2];

  let actual = null;
  let prior = null;
  let momPct = null;
  let delta = null;
  let deltaUnit = def.unit;

  if (def.transform === 'yoy_pct') {
    if (n < 14) throw new Error(`月度同比序列 ${def.id} 不足 14 期`);
    const baseLatest = observations[n - 13];
    const basePrior = observations[n - 14];
    actual = round(((latestRaw.value / baseLatest.value) - 1) * 100, 2);
    prior = round(((priorRaw.value / basePrior.value) - 1) * 100, 2);
    momPct = round(((latestRaw.value / priorRaw.value) - 1) * 100, 2);
    delta = actual !== null && prior !== null ? round(actual - prior, 2) : null;
    deltaUnit = 'pct';
  } else if (def.transform === 'mom_diff') {
    if (n < 3) throw new Error(`环比差分序列 ${def.id} 不足 3 期`);
    const prev2Raw = observations[n - 3];
    actual = round(latestRaw.value - priorRaw.value, 1);
    prior = round(priorRaw.value - prev2Raw.value, 1);
    delta = actual !== null && prior !== null ? round(actual - prior, 1) : null;
    deltaUnit = '千人';
  } else if (def.transform === 'level_thousands') {
    actual = round(latestRaw.value / 1000, 1);
    prior = round(priorRaw.value / 1000, 1);
    delta = round(actual - prior, 1);
    deltaUnit = '千人';
  } else if (def.transform === 'level_bp_delta') {
    actual = round(latestRaw.value, 2);
    prior = round(priorRaw.value, 2);
    const fiveDayBase = observations[Math.max(0, n - 6)];
    delta = round((latestRaw.value - priorRaw.value) * 100, 1);
    momPct = round((latestRaw.value - fiveDayBase.value) * 100, 1); // 5-session bp change
    deltaUnit = 'bp';
  } else {
    actual = round(latestRaw.value, 2);
    prior = round(priorRaw.value, 2);
    delta = round(actual - prior, 2);
  }

  let signal = 'neutral';
  let signalLabel = '平稳';
  if (def.category === 'inflation' && delta !== null) {
    if (delta >= 0.15) { signal = 'hawkish'; signalLabel = '通胀边际升温'; }
    else if (delta <= -0.1) { signal = 'dovish'; signalLabel = '通胀边际回落'; }
  } else if (def.id === 'PAYEMS' && actual !== null) {
    if (actual < 80) { signal = 'risk_off'; signalLabel = '就业显著降温'; }
    else if (actual > 250) { signal = 'hawkish'; signalLabel = '就业偏强'; }
  } else if (def.id === 'UNRATE' && delta !== null) {
    if (delta >= 0.2) { signal = 'risk_off'; signalLabel = '失业率上行'; }
  } else if (def.id === 'ICSA' && actual !== null) {
    if (actual >= 250 || (delta ?? 0) >= 20) { signal = 'risk_off'; signalLabel = '初请人数抬升'; }
  } else if (def.id === 'DGS10' && momPct !== null) {
    if (momPct >= 12) { signal = 'hawkish'; signalLabel = '长端利率5日急升'; }
    else if (momPct <= -12) { signal = 'dovish'; signalLabel = '长端利率5日回落'; }
  } else if (def.id === 'VIXCLS' && actual !== null) {
    if (actual >= 22) { signal = 'risk_off'; signalLabel = '高波动警戒'; }
    else if (actual <= 15) { signal = 'calm'; signalLabel = '低波动区间'; }
  }

  return {
    id: def.id,
    name: def.name,
    category: def.category,
    frequency: def.frequency,
    stars: def.stars,
    period: latestRaw.date,
    priorPeriod: priorRaw.date,
    actual,
    prior,
    consensus: null, // Explicitly unverified unless official consensus source is provided
    delta,
    deltaUnit,
    secondaryMetric:
      def.transform === 'yoy_pct'
        ? { label: '环比 MoM', value: `${momPct >= 0 ? '+' : ''}${momPct}%` }
        : def.transform === 'level_bp_delta'
        ? { label: '5日累计', value: `${momPct >= 0 ? '+' : ''}${momPct}bp` }
        : null,
    unit: def.unit,
    signal,
    signalLabel,
    impactNote: def.impactNote,
    sourceName: `St. Louis Fed · FRED (${def.id})`,
    sourceUrl: def.url,
    verifiedAt: fetchedAt,
  };
}

export function createMacroFredService() {
  const memory = new Map();
  let inFlight = null;

  async function readRows(env = {}) {
    if (env.DB) {
      const { results } = await env.DB.prepare('SELECT series_id, payload FROM icmf_macro_series').all();
      return new Map((results || []).map(r => [r.series_id, JSON.parse(r.payload)]));
    }
    return new Map(memory);
  }

  async function saveRow(env = {}, id, row) {
    memory.set(id, row);
    if (env.DB) {
      await env.DB.prepare(`
        INSERT INTO icmf_macro_series (series_id, payload, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(series_id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
      `).bind(id, JSON.stringify(row), row.updatedAt).run();
    }
  }

  async function fetchOneSeries(def, env = {}, fetchImpl = fetch, nowIso = new Date().toISOString()) {
    const apiKey = env.FRED_API_KEY || process.env.FRED_API_KEY;
    if (apiKey) {
      const apiUrl = `https://api.stlouisfed.org/fred/series/observations?series_id=${def.id}&api_key=${encodeURIComponent(apiKey)}&file_type=json&sort_order=desc&limit=20`;
      const res = await fetchImpl(apiUrl, {
        headers: { Accept: 'application/json', 'User-Agent': 'ICMFGoogleWorkbench/4.0' },
        signal: AbortSignal.timeout(9000),
      });
      if (!res.ok) throw new Error(`FRED API HTTP ${res.status}`);
      const data = await res.json();
      const obs = (data.observations || [])
        .filter(o => o.date && o.value !== '.' && Number.isFinite(Number(o.value)))
        .map(o => ({ date: o.date, value: Number(o.value) }))
        .reverse();
      return computeMacroMetric(def, obs, nowIso);
    }

    const csvUrl = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(def.id)}`;
    const res = await fetchImpl(csvUrl, {
      headers: { Accept: 'text/csv,*/*', 'User-Agent': 'ICMFGoogleWorkbench/4.0' },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) throw new Error(`FRED CSV HTTP ${res.status}`);
    const text = await res.text();
    const obs = parseFredCsv(text).slice(-24);
    return computeMacroMetric(def, obs, nowIso);
  }

  async function read(env = {}) {
    const rows = await readRows(env);
    const items = [];
    const errors = [];
    let latestUpdate = null;
    for (const def of FRED_SERIES_DEFINITIONS) {
      const saved = rows.get(def.id);
      if (saved?.metric) items.push(saved.metric);
      if (saved?.error) errors.push({ id: def.id, name: def.name, error: saved.error, at: saved.updatedAt });
      if (saved?.updatedAt && (!latestUpdate || saved.updatedAt > latestUpdate)) latestUpdate = saved.updatedAt;
    }
    return {
      items,
      errors,
      totalSeries: FRED_SERIES_DEFINITIONS.length,
      updatedAt: latestUpdate,
      durable: Boolean(env.DB),
      consensusNotice: '官方 FRED 序列提供经核验的实际值（Actual）与前值（Prior）；第三方商业一致预期（Consensus）未经授权不自动虚构，以边际变化与历史分位识别冲击。',
    };
  }

  async function refresh(env = {}, options = {}) {
    if (inFlight) return inFlight;
    inFlight = (async () => {
      const now = options.now ? new Date(options.now) : new Date();
      const nowIso = now.toISOString();
      const fetchImpl = options.fetchImpl || fetch;
      const rows = await readRows(env);

      await Promise.all(
        FRED_SERIES_DEFINITIONS.map(async def => {
          const prev = rows.get(def.id);
          const ttl = options.force ? 30_000 : TWO_HOURS;
          if (prev?.updatedAt && !prev.error && now.getTime() - Date.parse(prev.updatedAt) < ttl) return;
          try {
            const metric = await fetchOneSeries(def, env, fetchImpl, nowIso);
            await saveRow(env, def.id, { metric, error: null, updatedAt: nowIso });
          } catch (err) {
            await saveRow(env, def.id, {
              metric: prev?.metric || null,
              error: err instanceof Error ? err.message : String(err),
              updatedAt: nowIso,
            });
          }
        })
      );
      return read(env);
    })();

    try {
      return await inFlight;
    } finally {
      inFlight = null;
    }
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
    if (url.pathname === '/api/macro') {
      if (request.method !== 'GET') return jsonResponse({ error: 'Method not allowed' }, 405);
      const current = await read(env);
      if (!current.items.length) return jsonResponse(await refresh(env));
      return jsonResponse(current);
    }
    if (url.pathname === '/api/macro/refresh') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) return jsonResponse({ error: '刷新必须从本站发起' }, 403);
      return jsonResponse(await refresh(env, { force: true }));
    }
    return null;
  }

  return { read, refresh, handle };
}
