// Google Gemini Dual-Tier Impact Analyst (Flash for fast triage, Pro for 5-star & Pre-Market Briefing)
// Always includes a zero-key deterministic ICMF rule-based institutional fallback.

export function crossCheckTickersWithTemperature(tickers = [], temperatureSnapshot = null) {
  if (!temperatureSnapshot?.stocks || !tickers?.length) return [];
  const byTicker = new Map(temperatureSnapshot.stocks.map(s => [s.ticker.toUpperCase(), s]));
  return tickers
    .map(t => byTicker.get(String(t).toUpperCase()))
    .filter(Boolean)
    .map(stock => {
      const temp = stock.temperature;
      let regimeNote = '温度中性，按事件本身边际信息定价';
      if (temp !== null && temp >= 80) {
        regimeNote = '处于「过热」高拥挤区（≥80），警惕利好兑现后的获利回吐（利好不涨风险）';
      } else if (temp !== null && temp >= 65) {
        regimeNote = '处于「趋势」强势区，关注催化是否确认中期景气延续';
      } else if (temp !== null && temp <= 35) {
        regimeNote = '处于「冰冻/低温」低预期区（≤35），重点观察利空落地后是否放量企稳（利空不跌韧性）';
      } else if (stock.stage === '降温') {
        regimeNote = '处于「降温」回撤阶段，需等待风险释放与关键均线企稳';
      }
      return {
        ticker: stock.ticker,
        name: stock.name,
        sectorName: stock.sectorName,
        temperature: stock.temperature,
        stage: stock.stage,
        dayReturn: stock.dayReturn,
        weekReturn: stock.weekReturn,
        relativeWeek: stock.relativeWeek,
        asOf: stock.asOf,
        riskGate: stock.riskGate,
        regimeNote,
      };
    });
}

export function analyzeEventDeterministic(event, temperatureSnapshot = null) {
  const tickerChecks = crossCheckTickersWithTemperature(event.tickers || event.symbols || [], temperatureSnapshot);
  const stars = event.stars || 4;
  const kindLabel =
    event.kind === 'sec'
      ? 'SEC 重大/异常披露'
      : event.kind === 'hearing'
      ? '国会委员会听证'
      : event.kind === 'bill'
      ? '国会重点立法程序'
      : event.kind === 'rule'
      ? 'BIS / 联邦公报监管规则'
      : '宏观与机构周期催化';

  const hotTickers = tickerChecks.filter(t => (t.temperature ?? 0) >= 80);
  const coldTickers = tickerChecks.filter(t => (t.temperature ?? 50) <= 35);

  let temperatureSynthesis = '未匹配到股票池个股温度快照，请结合宽基指数（SPY / QQQ）波动率核验。';
  if (tickerChecks.length) {
    const badgeList = tickerChecks
      .slice(0, 4)
      .map(t => `${t.ticker}(${t.temperature ?? '—'}分·${t.stage})`)
      .join('、');
    if (hotTickers.length) {
      temperatureSynthesis = `关联标的 ${badgeList}；其中 ${hotTickers.map(t => t.ticker).join('/')} 温度已处过热区，严防预期提前计价后的双向剧震。`;
    } else if (coldTickers.length) {
      temperatureSynthesis = `关联标的 ${badgeList}；其中 ${coldTickers.map(t => t.ticker).join('/')} 处于低温低预期区间，关注事件落地是否构成预期止跌拐点。`;
    } else {
      temperatureSynthesis = `关联标的当前状态：${badgeList}；尚未出现极端拥挤，重点跟踪事件实际条款与成交量放大信号。`;
    }
  }

  return {
    engine: 'icmf-rule-engine',
    engineLabel: 'ICMF 规则与温度交叉引擎',
    categoryLabel: kindLabel,
    severityLabel: stars >= 5 ? 'S级 · 5星核心预警' : 'A级 · 4星重点跟踪',
    headline: event.title,
    impactSummary: event.summary || event.description || '官方信源状态更新，请核对原始披露条款。',
    temperatureCrossCheck: temperatureSynthesis,
    watchAction: event.watch || '核验官方原文生效节点、豁免范围及 T₀→T+1 常规盘量价响应。',
    tickerChecks,
  };
}

export async function analyzeEventWithGemini(event, temperatureSnapshot, { apiKey, model = 'gemini-2.5-flash', enableGrounding = false, fetchImpl = fetch } = {}) {
  const baseline = analyzeEventDeterministic(event, temperatureSnapshot);
  if (!apiKey) return baseline;

  const prompt = [
    '你是严谨的美股机构投研风控分析师（ICMF 框架）。请基于以下已核验的官方事件与关联个股常规盘温度状态，输出简明、克制、不夸大、绝不虚构未提供数字的美股冲击研判 JSON。',
    `事件标题：${event.title}`,
    `事件类型：${baseline.categoryLabel}（${event.stars || 4}星）`,
    `事件日期：${event.date} ${event.time ? event.time + ' ET' : ''}`,
    `事件状态：${event.status || event.state || '已记录'}`,
    `官方摘要：${baseline.impactSummary}`,
    `继续观察点：${baseline.watchAction}`,
    `关联标的温度状态：${JSON.stringify(baseline.tickerChecks.map(t => ({ ticker: t.ticker, temperature: t.temperature, stage: t.stage, weekReturn: t.weekReturn, relativeWeek: t.relativeWeek })))}`,
    '请严格返回 JSON 对象，字段包括：',
    '- direction: "偏多" | "偏空" | "双向高波动" | "中性待核"',
    '- transmission: 一句话说明宏观/政策/披露如何传导到板块或盈利估值（不超过75字）',
    '- temperatureRisk: 结合标的当前温度阶段（如过热防利好兑现、冰冻看利空不跌）给出交易盘面观察提示（不超过75字）',
    '- keyCheck: 下一交易日最关键的一个验证点（不超过55字）',
  ].join('\n');

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 450,
        ...(!enableGrounding ? { responseMimeType: 'application/json' } : {}),
      },
      ...(enableGrounding ? { tools: [{ google_search: {} }] } : {}),
    };
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return baseline;
    const payload = await res.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return baseline;
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      ...baseline,
      engine: model,
      engineLabel: `Google Gemini (${model})`,
      aiDirection: parsed.direction || '双向高波动',
      impactSummary: parsed.transmission || baseline.impactSummary,
      temperatureCrossCheck: parsed.temperatureRisk || baseline.temperatureCrossCheck,
      watchAction: parsed.keyCheck || baseline.watchAction,
    };
  } catch {
    return baseline;
  }
}

export async function synthesizeBriefingSummary({ dateET, environment, topSectors, macroSignals, upcomingHighStars, recentCatalysts, movers }, { apiKey, model = 'gemini-2.5-pro', fetchImpl = fetch } = {}) {
  const envScore = environment?.score ?? '—';
  const envStage = environment?.stage ?? '待核验';
  const hotSector = topSectors?.[0];
  const weakSector = topSectors?.at(-1);
  const hawkishMacros = macroSignals.filter(m => m.signal === 'hawkish' || m.signal === 'risk_off');

  const deterministicLines = [
    `市场环境温度 ${envScore}/100（${envStage}），${environment?.summary || '宽基常规盘表现待更新'}`,
    hotSector && weakSector
      ? `板块分化：最强为「${hotSector.name}」（${hotSector.score ?? '—'}分·${hotSector.stage}），最弱为「${weakSector.name}」（${weakSector.score ?? '—'}分·${weakSector.stage}）。`
      : '板块轮动数据按最近常规盘快照展示。',
    hawkishMacros.length
      ? `宏观警戒项：${hawkishMacros.map(m => `${m.name}(${m.actual}${m.unit}·${m.signalLabel})`).join('；')}，需留意折现率与波动率压制。`
      : '官方 FRED 核心宏观序列暂无极端跳升，关注即将公布的预定日程。',
    upcomingHighStars.length
      ? `近期 4/5 星焦点：${upcomingHighStars.slice(0, 3).map(e => `${e.date} ${e.title}`).join('；')}。`
      : '未来 72 小时无新增 4/5 星法定排期事件，以跟踪已发布政策执行与个股温度迁移为主。',
  ];

  const fallback = {
    engine: 'icmf-rule-engine',
    engineLabel: 'ICMF 制度与温度归因引擎',
    headline: `${dateET} 美股盘前主线：环境${envStage}（${envScore}分），聚焦 ${upcomingHighStars.length} 项高星催化与 ${recentCatalysts.length} 项监管/SEC 增量`,
    bullets: deterministicLines,
    riskNote: '严格区分官方已披露实值、规则日程与价格温度代理；盘前不追高温度≥80的过热标的。',
  };

  if (!apiKey) return fallback;

  const prompt = [
    `你是美股机构盘前策略主笔（ICMF 框架）。请根据以下 ${dateET}（美东日期）已核验的真实系统快照，生成一份精炼的中文《盘前主线研判》（JSON）。严禁编造任何未提供的价格或预测数字。`,
    `环境温度：${JSON.stringify({ score: envScore, stage: envStage, summary: environment?.summary })}`,
    `板块温度排序：${JSON.stringify((topSectors || []).map(s => ({ name: s.name, score: s.score, stage: s.stage, weekReturn: s.weekReturn })))}`,
    `FRED 官方宏观实值：${JSON.stringify((macroSignals || []).map(m => ({ name: m.name, actual: m.actual, prior: m.prior, unit: m.unit, period: m.period, signalLabel: m.signalLabel })))}`,
    `未来关键4/5星日程：${JSON.stringify((upcomingHighStars || []).slice(0, 6).map(e => ({ date: e.date, title: e.title, stars: e.stars })))}`,
    `近期SEC/国会/BIS扫描：${JSON.stringify((recentCatalysts || []).slice(0, 5).map(c => ({ date: c.date, title: c.title, status: c.status, tickers: c.tickers })))}`,
    `显著温度异动股：${JSON.stringify((movers || []).slice(0, 6).map(m => ({ ticker: m.ticker, temp: m.temperature, delta: m.delta, stage: m.stage, dayReturn: m.dayReturn })))}`,
    '返回严格 JSON：{ "headline": "35字内今日核心主线标题", "bullets": ["主线1", "主线2", "主线3", "主线4"], "riskNote": "50字内风控纪律提示" }',
  ].join('\n');

  for (const candidateModel of [model, 'gemini-2.5-flash']) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 700, responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(14000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
      const match = rawText.match(/\{[\s\S]*\}/);
      if (!match) continue;
      const parsed = JSON.parse(match[0]);
      if (parsed.headline && Array.isArray(parsed.bullets) && parsed.bullets.length) {
        return {
          engine: candidateModel,
          engineLabel: `Google Gemini (${candidateModel})`,
          headline: parsed.headline,
          bullets: parsed.bullets.slice(0, 5),
          riskNote: parsed.riskNote || fallback.riskNote,
        };
      }
    } catch {
      // try fallback model or deterministic
    }
  }
  return fallback;
}
