// Multi-Channel Alert Dispatcher (Google Chat, Enterprise WeChat / WeCom, PushPlus, ServerChan)
// + Pre-Market Briefing Generator + Idempotent SQLite Deduplication Ledger

import { analyzeEventWithGemini, crossCheckTickersWithTemperature, synthesizeBriefingSummary } from './gemini-analyst.mjs';
import { extractSignificantTemperatureMovers } from './temperature-live.mjs';

const DEFAULT_ALERT_CONFIG = {
  enabled: true,
  minStars: 4,
  pushPreMarketBriefing: true,
  watchOnly: false,
  enableGeminiSearchGrounding: false,
  geminiModel: 'gemini-2.5-flash',
  googleChatWebhookUrl: '',
  wecomWebhookUrl: '',
  pushplusToken: '',
  serverchanSendKey: '',
  geminiApiKey: '',
};

const SECRET_FIELDS = [
  ['googleChatWebhookUrl', 'GOOGLE_CHAT_WEBHOOK_URL'],
  ['wecomWebhookUrl', 'WECOM_WEBHOOK_URL'],
  ['pushplusToken', 'PUSHPLUS_TOKEN'],
  ['serverchanSendKey', 'SERVERCHAN_SENDKEY'],
  ['geminiApiKey', 'GEMINI_API_KEY'],
];

export function maskSecret(value) {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://')) {
    try {
      const u = new URL(trimmed);
      const tail = trimmed.slice(-6);
      return `${u.origin}${u.pathname.slice(0, 18)}…****${tail}`;
    } catch {
      return `****${trimmed.slice(-4)}`;
    }
  }
  if (trimmed.length <= 8) return '****';
  return `${trimmed.slice(0, 3)}****${trimmed.slice(-4)}`;
}

function isMaskedPlaceholder(val) {
  return typeof val === 'string' && val.includes('****');
}

const etFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const cstFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function nowET(date = new Date()) {
  const p = Object.fromEntries(etFormatter.formatToParts(date).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

function shiftDays(dateStr, days) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatGoogleChatCard(alert) {
  const starText = '★'.repeat(Math.max(1, Math.min(5, alert.stars || 4)));
  const primaryLink = alert.sources?.[0]?.url;
  const tickerText = alert.analysis?.tickerChecks?.length
    ? alert.analysis.tickerChecks.map(t => `<b>${t.ticker}</b> (${t.temperature ?? '—'}分 · ${t.stage})`).join('  |  ')
    : (alert.tickers?.length ? alert.tickers.join(' · ') : '宽基宏观 / 全市场');

  const widgets = [
    {
      decoratedText: {
        topLabel: `${alert.analysis?.categoryLabel || '美股事件预警'} · ${alert.changeLabel || '状态触发'}`,
        text: `<b>${starText} (${alert.stars}星)</b> · 美东 ${alert.date}${alert.time ? ' ' + alert.time : ''}${alert.aiDirection ? ` · AI判断：<b>${alert.aiDirection}</b>` : ''}`,
        wrapText: true,
      },
    },
    {
      textParagraph: {
        text: `<b>核心摘要：</b>${alert.analysis?.impactSummary || alert.summary}`,
      },
    },
    {
      textParagraph: {
        text: `<b>关联标的与温度：</b>${tickerText}<br><b>盘面温度交叉：</b>${alert.analysis?.temperatureCrossCheck || '按常规盘量价验证'}`,
      },
    },
    {
      textParagraph: {
        text: `<b>下一步核验：</b>${alert.analysis?.watchAction || alert.watch || '核对官方原始披露'}`,
      },
    },
  ];

  if (primaryLink) {
    widgets.push({
      buttonList: {
        buttons: [
          {
            text: `查看官方出处 (${alert.sources[0].name || '原文'})`,
            onClick: { openLink: { url: primaryLink } },
          },
        ],
      },
    });
  }

  const fallbackText = `【ICMF 美股预警 ${starText}】${alert.title}\n日期：${alert.date}${alert.time ? ' ' + alert.time + ' ET' : ''}\n摘要：${alert.analysis?.impactSummary || alert.summary}\n温度交叉：${alert.analysis?.temperatureCrossCheck || ''}\n观察：${alert.analysis?.watchAction || ''}${primaryLink ? `\n出处：${primaryLink}` : ''}`;

  return {
    text: fallbackText,
    cardsV2: [
      {
        cardId: `icmf-${alert.id}-${Date.now()}`,
        card: {
          header: {
            title: `ICMF 美股事件预警 · ${alert.stars}星`,
            subtitle: alert.title,
          },
          sections: [{ widgets }],
        },
      },
    ],
  };
}

export function formatWechatMarkdown(alert) {
  const starText = '★'.repeat(Math.max(1, Math.min(5, alert.stars || 4)));
  const color = (alert.stars || 4) >= 5 ? 'warning' : 'info';
  const tickerLine = alert.analysis?.tickerChecks?.length
    ? alert.analysis.tickerChecks.map(t => `${t.ticker}(${t.temperature ?? '—'}分·${t.stage})`).join('、')
    : (alert.tickers?.length ? alert.tickers.join('、') : '美股宽基/宏观');
  const links = (alert.sources || [])
    .filter(s => s.url?.startsWith('https://'))
    .slice(0, 2)
    .map(s => `[${s.name || '官方原文'}](${s.url})`)
    .join(' | ');

  return [
    `### <font color="${color}">【ICMF 美股预警 ${starText}】</font> ${alert.title}`,
    `> **分类**：${alert.analysis?.categoryLabel || '美股催化'}（${alert.changeLabel || '最新扫描'}）`,
    `> **时间**：美东 ${alert.date}${alert.time ? ' ' + alert.time : ''}${alert.aiDirection ? ` · **研判**：${alert.aiDirection}` : ''}`,
    `> **关联标的**：${tickerLine}`,
    '',
    `**事件与传导**：${alert.analysis?.impactSummary || alert.summary}`,
    `**温度交叉风控**：${alert.analysis?.temperatureCrossCheck || '请结合常规盘量价核验'}`,
    `**继续观察**：${alert.analysis?.watchAction || alert.watch || '核对官方披露细则'}`,
    links ? `**原始信源**：${links}` : '',
    `<font color="comment">研判引擎：${alert.analysis?.engineLabel || 'ICMF'} · 推送时间 ${cstFormatter.format(new Date())} 北京时间</font>`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function formatBriefingMarkdown(briefing) {
  const macroLines = (briefing.macroHighlights || [])
    .slice(0, 6)
    .map(m => `- **${m.name}**：实值 **${m.actual}${m.unit}**（前值 ${m.prior}${m.unit}，变化 ${m.delta >= 0 ? '+' : ''}${m.delta}${m.deltaUnit}）· *${m.signalLabel}*`)
    .join('\n');
  const eventLines = (briefing.upcomingHighStars || [])
    .slice(0, 5)
    .map(e => `- [${e.date}${e.time ? ' ' + e.time : ''}] **★${e.stars} ${e.title}** ${e.tickers?.length ? `(${e.tickers.slice(0, 4).join('/')})` : ''}`)
    .join('\n');
  const catalystLines = (briefing.recentCatalysts || [])
    .slice(0, 4)
    .map(c => `- [${c.date}] **★${c.stars} ${c.title}** — *${c.status}* ${c.sources?.[0]?.url ? `[原文](${c.sources[0].url})` : ''}`)
    .join('\n');
  const moverLines = (briefing.temperatureMovers || [])
    .slice(0, 5)
    .map(m => `- **${m.ticker}** (${m.name})：温度 **${m.temperature}** (${m.delta >= 0 ? '+' : ''}${m.delta}) · **${m.stage}** · 单日 ${m.dayReturn != null ? (m.dayReturn >= 0 ? '+' : '') + m.dayReturn + '%' : '—'}`)
    .join('\n');

  return [
    `## 【ICMF 美股盘前简报】${briefing.dateET}（美东）`,
    `**${briefing.synthesis.headline}**`,
    '',
    '### 一、今日主线与环境温度',
    ...(briefing.synthesis.bullets || []).map(b => `- ${b}`),
    `> **风控纪律**：${briefing.synthesis.riskNote}`,
    '',
    '### 二、FRED 官方宏观实值与边际变化',
    macroLines || '- 暂无宏观序列记录',
    '',
    '### 三、今日及未来 72 小时 4/5 星重磅日程',
    eventLines || '- 未来 72 小时无已排期 4/5 星法定事件',
    '',
    '### 四、近期 SEC / 国会法案 / BIS 芯片规则扫描',
    catalystLines || '- 暂无新增异常监管披露',
    '',
    '### 五、股票池显著温度异动雷达',
    moverLines || '- 暂无超阈值温度跃迁',
    '',
    `*生成时间：${briefing.generatedAtBeijing} · 引擎：${briefing.synthesis.engineLabel}*`,
  ].join('\n');
}

async function sendToChannel(channel, credentials, payload, fetchImpl = fetch) {
  if (channel === 'google_chat') {
    const url = credentials.googleChatWebhookUrl;
    if (!url) return { skipped: true, reason: '未配置 Google Chat Webhook' };
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify(payload.googleChat),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Google Chat HTTP ${res.status}`);
    return { ok: true, detail: `HTTP ${res.status}` };
  }

  if (channel === 'wecom') {
    const url = credentials.wecomWebhookUrl;
    if (!url) return { skipped: true, reason: '未配置企业微信 Webhook' };
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({
        msgtype: 'markdown',
        markdown: { content: payload.markdown.slice(0, 4000) },
      }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || (data.errcode && data.errcode !== 0)) {
      throw new Error(`企业微信返回 ${data.errmsg || res.status}`);
    }
    return { ok: true, detail: 'errcode 0' };
  }

  if (channel === 'pushplus') {
    const token = credentials.pushplusToken;
    if (!token) return { skipped: true, reason: '未配置 PushPlus Token' };
    const cleanMd = payload.markdown.replace(/<\/?font[^>]*>/g, '');
    const res = await fetchImpl('https://www.pushplus.plus/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({
        token,
        title: payload.title.slice(0, 90),
        content: cleanMd,
        template: 'markdown',
      }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || (data.code && data.code !== 200)) {
      throw new Error(`PushPlus 返回 ${data.msg || res.status}`);
    }
    return { ok: true, detail: `code ${data.code || 200}` };
  }

  if (channel === 'serverchan') {
    const key = credentials.serverchanSendKey;
    if (!key) return { skipped: true, reason: '未配置 Server酱 SendKey' };
    const cleanMd = payload.markdown.replace(/<\/?font[^>]*>/g, '');
    const url = `https://sctapi.ftqq.com/${encodeURIComponent(key)}.send`;
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({
        title: payload.title.slice(0, 32),
        desp: cleanMd,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || (data.code && data.code !== 0)) {
      throw new Error(`Server酱返回 ${data.message || res.status}`);
    }
    return { ok: true, detail: 'code 0' };
  }

  return { skipped: true, reason: '未知通道' };
}

export function createAlertAndBriefingService({ calendarSync, catalystScanner, temperatureEngine, macroService, staticEventsProvider = () => [] }) {
  let memoryConfig = { ...DEFAULT_ALERT_CONFIG };
  const memoryLedger = new Map();
  const memoryBriefings = new Map();

  async function readRawConfig(env = {}) {
    let saved = { ...DEFAULT_ALERT_CONFIG };
    if (env.DB) {
      const row = await env.DB.prepare('SELECT payload FROM icmf_alert_channels WHERE id = ?').bind('default').first();
      if (row?.payload) saved = { ...saved, ...JSON.parse(row.payload) };
    } else {
      saved = { ...saved, ...memoryConfig };
    }

    const effective = { ...saved };
    const sources = {};
    for (const [field, envKey] of SECRET_FIELDS) {
      const envVal = Object.hasOwn(env, envKey) ? env[envKey] : process.env[envKey];
      if (saved[field]) {
        sources[field] = 'db';
      } else if (envVal) {
        effective[field] = envVal;
        sources[field] = 'env';
      } else {
        sources[field] = 'none';
      }
    }
    return { saved, effective, sources };
  }

  async function saveRawConfig(env = {}, patch) {
    const { saved } = await readRawConfig(env);
    const next = { ...saved };
    for (const key of ['enabled', 'pushPreMarketBriefing', 'watchOnly', 'enableGeminiSearchGrounding']) {
      if (typeof patch[key] === 'boolean') next[key] = patch[key];
    }
    if ([4, 5, 3].includes(Number(patch.minStars))) next.minStars = Number(patch.minStars);
    if (typeof patch.geminiModel === 'string' && patch.geminiModel.trim()) next.geminiModel = patch.geminiModel.trim();
    for (const [field] of SECRET_FIELDS) {
      if (typeof patch[field] === 'string' && !isMaskedPlaceholder(patch[field])) {
        next[field] = patch[field].trim();
      }
    }
    memoryConfig = next;
    const nowIso = new Date().toISOString();
    if (env.DB) {
      await env.DB.prepare(`
        INSERT INTO icmf_alert_channels (id, payload, updated_at) VALUES ('default', ?, ?)
        ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
      `).bind(JSON.stringify(next), nowIso).run();
    }
    return readPublicConfig(env);
  }

  async function readLedger(env = {}, limit = 40) {
    if (env.DB) {
      const { results } = await env.DB.prepare(
        'SELECT dedupe_key, event_id, channel, title, stars, status, response_detail, sent_at FROM icmf_alert_ledger ORDER BY sent_at DESC LIMIT ?'
      ).bind(limit).all();
      return results || [];
    }
    return [...memoryLedger.values()].sort((a, b) => b.sent_at.localeCompare(a.sent_at)).slice(0, limit);
  }

  async function hasLedgerSent(env = {}, dedupeKey) {
    if (env.DB) {
      const row = await env.DB.prepare('SELECT status FROM icmf_alert_ledger WHERE dedupe_key = ?').bind(dedupeKey).first();
      return row?.status === 'sent';
    }
    return memoryLedger.get(dedupeKey)?.status === 'sent';
  }

  async function recordLedger(env = {}, entry) {
    memoryLedger.set(entry.dedupe_key, entry);
    if (env.DB) {
      await env.DB.prepare(`
        INSERT INTO icmf_alert_ledger (dedupe_key, event_id, channel, title, stars, status, response_detail, sent_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(dedupe_key) DO UPDATE SET status = excluded.status, response_detail = excluded.response_detail, sent_at = excluded.sent_at
      `).bind(
        entry.dedupe_key,
        entry.event_id,
        entry.channel,
        entry.title,
        entry.stars,
        entry.status,
        entry.response_detail || '',
        entry.sent_at
      ).run();
    }
  }

  function activeChannelsFor(effective) {
    const list = [];
    if (effective.googleChatWebhookUrl) list.push('google_chat');
    if (effective.wecomWebhookUrl) list.push('wecom');
    if (effective.pushplusToken) list.push('pushplus');
    if (effective.serverchanSendKey) list.push('serverchan');
    return list;
  }

  async function readPublicConfig(env = {}) {
    const { effective, sources } = await readRawConfig(env);
    const ledger = await readLedger(env, 35);
    return {
      enabled: effective.enabled,
      minStars: effective.minStars,
      pushPreMarketBriefing: effective.pushPreMarketBriefing,
      watchOnly: effective.watchOnly,
      enableGeminiSearchGrounding: effective.enableGeminiSearchGrounding,
      geminiModel: effective.geminiModel,
      channels: {
        google_chat: {
          configured: Boolean(effective.googleChatWebhookUrl),
          masked: maskSecret(effective.googleChatWebhookUrl),
          source: sources.googleChatWebhookUrl,
        },
        wecom: {
          configured: Boolean(effective.wecomWebhookUrl),
          masked: maskSecret(effective.wecomWebhookUrl),
          source: sources.wecomWebhookUrl,
        },
        pushplus: {
          configured: Boolean(effective.pushplusToken),
          masked: maskSecret(effective.pushplusToken),
          source: sources.pushplusToken,
        },
        serverchan: {
          configured: Boolean(effective.serverchanSendKey),
          masked: maskSecret(effective.serverchanSendKey),
          source: sources.serverchanSendKey,
        },
      },
      gemini: {
        configured: Boolean(effective.geminiApiKey),
        masked: maskSecret(effective.geminiApiKey),
        source: sources.geminiApiKey,
      },
      activeChannels: activeChannelsFor(effective),
      ledger,
      durable: Boolean(env.DB),
    };
  }

  async function dispatchAlertItem(env, alertItem, { force = false, targetChannels = null, fetchImpl = fetch } = {}) {
    const { effective } = await readRawConfig(env);
    const channels = targetChannels || activeChannelsFor(effective);
    if (!channels.length) {
      return [{ channel: 'none', status: 'skipped', detail: '尚未配置任何 Google Chat 或微信推送凭证' }];
    }

    const googleChat = formatGoogleChatCard(alertItem);
    const markdown = formatWechatMarkdown(alertItem);
    const payload = {
      title: `【ICMF ★${alertItem.stars}】${alertItem.title}`,
      googleChat,
      markdown,
    };

    const results = [];
    for (const ch of channels) {
      const dedupeKey = `${alertItem.dedupeBase}:${ch}`;
      if (!force && (await hasLedgerSent(env, dedupeKey))) {
        results.push({ channel: ch, status: 'deduped', detail: '幂等账本已推送，跳过重复打扰' });
        continue;
      }
      const sentAt = new Date().toISOString();
      try {
        const res = await sendToChannel(ch, effective, payload, fetchImpl);
        if (res.skipped) {
          results.push({ channel: ch, status: 'skipped', detail: res.reason });
          continue;
        }
        await recordLedger(env, {
          dedupe_key: dedupeKey,
          event_id: alertItem.id,
          channel: ch,
          title: alertItem.title,
          stars: alertItem.stars || 4,
          status: 'sent',
          response_detail: res.detail,
          sent_at: sentAt,
        });
        results.push({ channel: ch, status: 'sent', detail: res.detail });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await recordLedger(env, {
          dedupe_key: dedupeKey,
          event_id: alertItem.id,
          channel: ch,
          title: alertItem.title,
          stars: alertItem.stars || 4,
          status: 'error',
          response_detail: msg.slice(0, 180),
          sent_at: sentAt,
        });
        results.push({ channel: ch, status: 'error', detail: msg });
      }
    }
    return results;
  }

  async function generateBriefing(env = {}, options = {}) {
    const now = options.now ? new Date(options.now) : new Date();
    const et = nowET(now);
    const dateET = options.dateET || et.date;
    const next72h = shiftDays(dateET, 3);
    const next14d = shiftDays(dateET, 14);
    const prior14d = shiftDays(dateET, -14);
    const { effective } = await readRawConfig(env);

    const [calSnap, catSnap, tempSnap, macroSnap] = await Promise.all([
      calendarSync.read(env),
      catalystScanner.read(env),
      temperatureEngine.readSnapshot(env),
      macroService.read(env).then(m => (m.items.length ? m : macroService.refresh(env, options))),
    ]);

    const officialScheduleEvents = (calSnap.events || []).map(e => ({
      id: e.id,
      date: e.date,
      time: e.time,
      title: e.title,
      stars: e.kind === 'fomc' || e.kind === 'cpi' || e.kind === 'nfp' ? 5 : 4,
      category: 'macro',
      status: e.status === 'cancelled' ? '已取消' : '官方排期',
      tickers: ['SPY', 'QQQ'],
      sources: e.source ? [e.source] : [],
    }));

    const extraStatic = staticEventsProvider(dateET) || [];
    const allScheduled = [...officialScheduleEvents, ...extraStatic]
      .filter((e, idx, arr) => arr.findIndex(x => x.id === e.id) === idx)
      .filter(e => e.status !== '已取消');

    const upcomingHighStars = [
      ...allScheduled.filter(e => e.date >= dateET && e.date <= next14d && (e.stars || 4) >= 4),
      ...(catSnap.events || [])
        .filter(e => (e.date > dateET || (e.date === dateET && e.state === 'scheduled')) && e.date <= next14d && e.stars >= 4)
        .map(e => ({
          id: e.id,
          date: e.date,
          time: e.time,
          title: e.title,
          stars: e.stars,
          category: e.kind,
          status: e.status,
          summary: e.summary,
          watch: e.watch,
          tickers: e.tickers,
          sources: e.sources,
        })),
    ]
      .filter((e, idx, arr) => arr.findIndex(x => x.id === e.id) === idx)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || b.stars - a.stars)
      .map(e => ({
        ...e,
        temperatureChecks: crossCheckTickersWithTemperature(e.tickers, tempSnap).slice(0, 4),
      }));

    const recentCatalysts = (catSnap.events || [])
      .filter(e => e.kind !== 'insider' && e.date >= shiftDays(dateET, -21) && e.date <= dateET && !(e.date === dateET && e.state === 'scheduled') && e.stars >= 4)
      .sort((a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '') || b.stars - a.stars)
      .slice(0, 15)
      .map(e => ({
        ...e,
        temperatureChecks: crossCheckTickersWithTemperature(e.tickers, tempSnap).slice(0, 4),
      }));

    const insiderBuys = (catSnap.events || [])
      .filter(e => e.kind === 'insider')
      .sort((a, b) => b.date.localeCompare(a.date) || b.stars - a.stars)
      .slice(0, 12)
      .map(e => ({
        ...e,
        temperatureChecks: crossCheckTickersWithTemperature(e.tickers, tempSnap).slice(0, 2),
      }));

    const focusMeta = [
      { ticker: 'ANT', label: 'Anthropic · 前沿 AI 大模型', theme: 'Claude 企业级 ARR · IPO 治理与高管增持' },
      { ticker: 'SPCX', label: 'SpaceX · 商业航天与算力基建', theme: 'Starship/Starlink · 513 亿美元 GPU 算力租赁' },
      { ticker: 'TSLA', label: '特斯拉 · 智驾 Robotaxi 与储能', theme: 'FSD/FMVSS 监管准入 · 独立战略与交付毛利' },
    ];
    const focusWatchlist = focusMeta.map(meta => {
      const stock = (tempSnap.stocks || []).find(s => s.ticker === meta.ticker);
      const eventsForTicker = (catSnap.events || [])
        .filter(e => (e.tickers || []).includes(meta.ticker))
        .sort((a, b) => b.date.localeCompare(a.date) || b.stars - a.stars)
        .slice(0, 4);
      return {
        ticker: meta.ticker,
        name: stock?.name || meta.label.split(' · ')[0],
        label: meta.label,
        theme: meta.theme,
        asOf: stock?.asOf || tempSnap.analysisAsOf,
        price: stock?.price ?? null,
        dayReturn: stock?.dayReturn ?? null,
        weekReturn: stock?.weekReturn ?? null,
        relativeWeek: stock?.relativeWeek ?? null,
        temperature: stock?.temperature ?? null,
        previousTemperature: stock?.previousTemperature ?? null,
        stage: stock?.stage || '待更新',
        direction: stock?.direction || 'flat',
        latestEvents: eventsForTicker,
      };
    });

    const topSectors = [...(tempSnap.sectors || [])].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    const temperatureMovers = extractSignificantTemperatureMovers(tempSnap, 12);

    const synthesis = await synthesizeBriefingSummary(
      {
        dateET,
        environment: tempSnap.environment,
        topSectors,
        macroSignals: macroSnap.items || [],
        upcomingHighStars,
        recentCatalysts,
        movers: temperatureMovers,
      },
      {
        apiKey: effective.geminiApiKey,
        model: 'gemini-2.5-pro',
        fetchImpl: options.fetchImpl || fetch,
      }
    );

    const briefing = {
      dateET,
      timeET: et.time,
      generatedAt: now.toISOString(),
      generatedAtBeijing: `${cstFormatter.format(now)} 北京时间`,
      windowRange: { prior14d, todayET: dateET, next72h, next14d },
      sourceFreshness: {
        calendarUpdatedAt: calSnap.updatedAt,
        catalystsUpdatedAt: catSnap.updatedAt,
        macroUpdatedAt: macroSnap.updatedAt,
        temperatureAsOf: tempSnap.analysisAsOf,
        temperatureGeneratedAt: tempSnap.generatedAt,
      },
      synthesis,
      environment: {
        asOf: tempSnap.environment?.asOf,
        score: tempSnap.environment?.score,
        previousScore: tempSnap.environment?.previousScore,
        stage: tempSnap.environment?.stage,
        direction: tempSnap.environment?.direction,
        summary: tempSnap.environment?.summary,
        benchmarks: tempSnap.environment?.benchmarks || [],
      },
      focusWatchlist,
      insiderBuys,
      sectors: topSectors.map(s => ({
        id: s.id,
        name: s.name,
        benchmark: s.benchmark,
        score: s.score,
        stage: s.stage,
        weekReturn: s.weekReturn,
        relativeWeek: s.relativeWeek,
        breadth: s.breadth,
        asOf: s.asOf,
      })),
      macroHighlights: macroSnap.items || [],
      macroConsensusNotice: macroSnap.consensusNotice,
      upcomingHighStars,
      recentCatalysts,
      temperatureMovers,
    };

    memoryBriefings.set(dateET, briefing);
    if (env.DB) {
      await env.DB.prepare(`
        INSERT INTO icmf_briefing_archives (briefing_date, payload, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(briefing_date) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
      `).bind(dateET, JSON.stringify(briefing), briefing.generatedAt).run();
    }
    return briefing;
  }

  async function readBriefing(env = {}, requestedDate = null) {
    const targetDate = requestedDate || nowET().date;
    let current = null;
    let historyDates = [];
    if (env.DB) {
      const row = await env.DB.prepare('SELECT payload FROM icmf_briefing_archives WHERE briefing_date = ?').bind(targetDate).first();
      if (row?.payload) current = JSON.parse(row.payload);
      const { results } = await env.DB.prepare('SELECT briefing_date, updated_at FROM icmf_briefing_archives ORDER BY briefing_date DESC LIMIT 14').all();
      historyDates = (results || []).map(r => r.briefing_date);
    } else {
      current = memoryBriefings.get(targetDate) || null;
      historyDates = [...memoryBriefings.keys()].sort().reverse().slice(0, 14);
    }
    if (!current && !requestedDate) {
      current = await generateBriefing(env);
      if (!historyDates.includes(current.dateET)) historyDates.unshift(current.dateET);
    }
    return { briefing: current, historyDates };
  }

  async function pushBriefing(env = {}, { dateET = null, force = true, fetchImpl = fetch } = {}) {
    const { effective } = await readRawConfig(env);
    const channels = activeChannelsFor(effective);
    if (!channels.length) {
      return { ok: false, results: [{ channel: 'none', status: 'skipped', detail: '请先配置至少一个 Google Chat 或微信推送凭证' }] };
    }
    const briefing = await generateBriefing(env, { dateET, fetchImpl });
    const markdown = formatBriefingMarkdown(briefing);
    const googleChat = {
      text: markdown.replace(/[#>*]/g, ''),
      cardsV2: [
        {
          cardId: `icmf-briefing-${briefing.dateET}-${Date.now()}`,
          card: {
            header: {
              title: `ICMF 美股盘前简报 · ${briefing.dateET} ET`,
              subtitle: briefing.synthesis.headline,
            },
            sections: [
              {
                widgets: [
                  {
                    textParagraph: {
                      text: (briefing.synthesis.bullets || []).map(b => `• ${b}`).join('<br>'),
                    },
                  },
                  {
                    textParagraph: {
                      text: `<b>重点排期 (${briefing.upcomingHighStars.length})：</b>` +
                        (briefing.upcomingHighStars.slice(0, 4).map(e => `${e.date} ★${e.stars} ${e.title}`).join('；') || '无新增4/5星法定排期'),
                    },
                  },
                  {
                    textParagraph: {
                      text: `<b>风控提示：</b>${briefing.synthesis.riskNote}`,
                    },
                  },
                ],
              },
            ],
          },
        },
      ],
    };

    const results = [];
    for (const ch of channels) {
      const dedupeKey = `briefing:${briefing.dateET}:${ch}`;
      if (!force && (await hasLedgerSent(env, dedupeKey))) {
        results.push({ channel: ch, status: 'deduped', detail: '今日盘前简报已推送' });
        continue;
      }
      const sentAt = new Date().toISOString();
      try {
        const res = await sendToChannel(ch, effective, {
          title: `【ICMF 盘前简报】${briefing.dateET} 美股主线`,
          googleChat,
          markdown,
        }, fetchImpl);
        await recordLedger(env, {
          dedupe_key: dedupeKey,
          event_id: `briefing-${briefing.dateET}`,
          channel: ch,
          title: `美股盘前简报 (${briefing.dateET})`,
          stars: 5,
          status: 'sent',
          response_detail: res.detail,
          sent_at: sentAt,
        });
        results.push({ channel: ch, status: 'sent', detail: res.detail });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await recordLedger(env, {
          dedupe_key: dedupeKey,
          event_id: `briefing-${briefing.dateET}`,
          channel: ch,
          title: `美股盘前简报 (${briefing.dateET})`,
          stars: 5,
          status: 'error',
          response_detail: msg.slice(0, 180),
          sent_at: sentAt,
        });
        results.push({ channel: ch, status: 'error', detail: msg });
      }
    }
    return { ok: results.some(r => r.status === 'sent'), briefingDate: briefing.dateET, results };
  }

  async function runPatrol(env = {}, options = {}) {
    const fetchImpl = options.fetchImpl || fetch;
    const now = options.now ? new Date(options.now) : new Date();
    const today = nowET(now).date;
    const prior3d = shiftDays(today, -3);
    const next7d = shiftDays(today, 7);
    const { effective } = await readRawConfig(env);

    const [calSnap, catSnap, macroSnap, tempSnap] = await Promise.all([
      calendarSync.refresh(env, { force: Boolean(options.force), fetcher: fetchImpl }),
      catalystScanner.refresh(env, { force: Boolean(options.force), fetchImpl, now }),
      macroService.refresh(env, { force: Boolean(options.force), fetchImpl, now }),
      options.refreshTemperature
        ? temperatureEngine.refresh(env, { scope: options.temperatureScope || 'priority', fetchImpl, now }).catch(() => temperatureEngine.readSnapshot(env))
        : temperatureEngine.readSnapshot(env),
    ]);

    const candidates = [];
    const minStars = effective.minStars || 4;
    const eventMap = new Map((catSnap.events || []).map(e => [e.id, e]));

    // 1. Newly detected catalyst changes (added / updated / rescheduled / cancelled)
    for (const chg of (catSnap.changes || []).slice(0, 20)) {
      const ev = eventMap.get(chg.eventId);
      if (!ev || ev.stars < minStars) continue;
      if (ev.date < prior3d && ev.state !== 'scheduled') continue;
      candidates.push({
        id: ev.id,
        title: ev.title,
        date: ev.date,
        time: ev.time,
        stars: ev.stars,
        kind: ev.kind,
        status: ev.status,
        state: ev.state,
        summary: ev.summary,
        watch: ev.watch,
        tickers: ev.tickers,
        sources: ev.sources,
        changeLabel: { added: '新增发现', updated: '程序进展', rescheduled: '日期改期', cancelled: '官方取消' }[chg.kind] || '状态变更',
        dedupeBase: `cat-chg:${ev.id}:${chg.kind}:${ev.date}:${ev.revisionKey || ev.state}`,
      });
    }

    // 2. Active upcoming T0 / recent high-star catalyst alerts (ensures first patrol alerts urgent items within [-2d, +3d])
    for (const ev of catSnap.events || []) {
      if (ev.stars < minStars || ev.state === 'cancelled') continue;
      const urgentUpcoming = ev.state === 'scheduled' && ev.date >= today && ev.date <= shiftDays(today, 2);
      const freshPublished = ev.date >= shiftDays(today, -2) && ev.date <= next7d && ['published', 'watch'].includes(ev.state);
      if (!urgentUpcoming && !freshPublished) continue;
      if (candidates.some(c => c.id === ev.id)) continue;
      candidates.push({
        id: ev.id,
        title: ev.title,
        date: ev.date,
        time: ev.time,
        stars: ev.stars,
        kind: ev.kind,
        status: ev.status,
        state: ev.state,
        summary: ev.summary,
        watch: ev.watch,
        tickers: ev.tickers,
        sources: ev.sources,
        changeLabel: urgentUpcoming ? '临近排期提醒' : '近期重点预警',
        dedupeBase: `cat-active:${ev.id}:${ev.state}:${ev.date}`,
      });
    }

    // 3. Official macro schedule changes (rescheduled/cancelled, or imminent additions within 45 days)
    const horizon45d = shiftDays(today, 45);
    for (const chg of (calSnap.changes || []).slice(0, 15)) {
      if (chg.newDate < today) continue;
      if (chg.kind === 'added' && chg.newDate > horizon45d) continue;
      candidates.push({
        id: chg.eventId,
        title: chg.title,
        date: chg.newDate,
        stars: 5,
        kind: 'macro',
        status: chg.kind === 'cancelled' ? '日程取消' : chg.kind === 'rescheduled' ? `改期（原 ${chg.oldDate}）` : '近期官方排期新增',
        summary: `美联储 / 财政部 / BLS 官方日程检测到变更：${chg.title}（${chg.newDate}）。`,
        watch: '核对最新官方发布时间窗口，调整期权与杠杆仓位暴露。',
        tickers: ['SPY', 'QQQ', 'TLT'],
        sources: [{ name: '官方日程核验源', url: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm' }],
        changeLabel: '官方日程变更',
        dedupeBase: `sched-chg:${chg.id}`,
      });
    }

    // 4. Macro FRED sharp regime triggers (e.g. VIX >= 22 or 10Y 5-day spike >= 12bp)
    for (const m of macroSnap.items || []) {
      if (m.signal === 'hawkish' || m.signal === 'risk_off') {
        if (m.stars < minStars) continue;
        if (m.period < shiftDays(today, -35)) continue;
        candidates.push({
          id: `fred-${m.id}-${m.period}`,
          title: `${m.name} 触发「${m.signalLabel}」警戒（实值 ${m.actual}${m.unit}）`,
          date: m.period,
          stars: m.stars,
          kind: 'macro',
          status: m.signalLabel,
          summary: `${m.name} 最新期（${m.period}）录得 ${m.actual}${m.unit}（前值 ${m.prior}${m.unit}，变化 ${m.delta >= 0 ? '+' : ''}${m.delta}${m.deltaUnit}）。${m.impactNote}`,
          watch: '结合美债收益率曲线与纳指高估值板块（AI半导体/软件）温度核对折现率压力。',
          tickers: ['SPY', 'QQQ', 'SOXX'],
          sources: [{ name: m.sourceName, url: m.sourceUrl }],
          changeLabel: '宏观阈值触发',
          dedupeBase: `macro-alert:${m.id}:${m.period}:${m.signal}`,
        });
      }
    }

    const todayMs = Date.parse(`${today}T00:00:00Z`);
    const distDays = d => Math.abs((Date.parse(`${d}T00:00:00Z`) - todayMs) / 86_400_000);
    const sortedCandidates = candidates
      .sort((a, b) => b.stars - a.stars || distDays(a.date) - distDays(b.date))
      .slice(0, 8);
    const dispatched = [];

    if (effective.enabled) {
      for (const item of sortedCandidates) {
        const analysis = await analyzeEventWithGemini(item, tempSnap, {
          apiKey: effective.geminiApiKey,
          model: item.stars >= 5 ? 'gemini-2.5-pro' : effective.geminiModel || 'gemini-2.5-flash',
          enableGrounding: effective.enableGeminiSearchGrounding,
          fetchImpl,
        });
        const enriched = {
          ...item,
          analysis,
          aiDirection: analysis.aiDirection,
        };
        const delivery = await dispatchAlertItem(env, enriched, { force: false, fetchImpl });
        dispatched.push({
          id: item.id,
          title: item.title,
          stars: item.stars,
          date: item.date,
          changeLabel: item.changeLabel,
          engine: analysis.engineLabel,
          delivery,
        });
      }
    }

    const briefing = await generateBriefing(env, { now, fetchImpl });

    return {
      patrolledAt: now.toISOString(),
      todayET: today,
      alertsEnabled: effective.enabled,
      activeChannels: activeChannelsFor(effective),
      sourcesSummary: {
        calendarOk: (calSnap.sources || []).filter(s => s.status === 'ok').length,
        catalystOk: (catSnap.sources || []).filter(s => s.status === 'ok').length,
        macroCount: (macroSnap.items || []).length,
        temperatureAsOf: tempSnap.analysisAsOf,
      },
      candidatesEvaluated: sortedCandidates.length,
      dispatched,
      briefingDate: briefing.dateET,
    };
  }

  async function sendTestAlert(env = {}, { channel = 'all', fetchImpl = fetch } = {}) {
    const tempSnap = await temperatureEngine.readSnapshot(env);
    const now = new Date();
    const et = nowET(now);
    const sampleEvent = {
      id: `test-alert-${Date.now()}`,
      title: 'ICMF 美股事件监测预警通道连通性验证（NVDA / FOMC 示例）',
      date: et.date,
      time: et.time,
      stars: 5,
      kind: 'sec',
      status: '通道联调测试',
      summary: '此消息用于确认你的 Google Chat / 微信推送通道已成功连接 ICMF 美股预警中心。后续当监测到 4/5 星 SEC 8-K 披露、国会法案进展、BIS 规则或宏观异常时，将自动去重推送。',
      watch: '确认手机/桌面端弹窗提醒正常，点击下方链接可验证官方原文跳转。',
      tickers: ['NVDA', 'SPY', 'QQQ'],
      sources: [{ name: 'SEC EDGAR 官方检索主页', url: 'https://www.sec.gov/edgar/searchedgar/companysearch' }],
      changeLabel: '手动连通测试',
      dedupeBase: `manual-test:${Date.now()}`,
    };
    const { effective } = await readRawConfig(env);
    const analysis = await analyzeEventWithGemini(sampleEvent, tempSnap, {
      apiKey: effective.geminiApiKey,
      model: effective.geminiModel || 'gemini-2.5-flash',
      fetchImpl,
    });
    const targetChannels = channel === 'all' ? activeChannelsFor(effective) : [channel];
    const results = await dispatchAlertItem(
      env,
      { ...sampleEvent, analysis, aiDirection: analysis.aiDirection },
      { force: true, targetChannels, fetchImpl }
    );
    return { ok: results.some(r => r.status === 'sent'), engine: analysis.engineLabel, results };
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

  function checkMutationAuth(request, url, env) {
    // Allow same-origin browser calls OR Cloud Scheduler Bearer/Header patrol token
    const patrolSecret = env.ICMF_PATROL_TOKEN || process.env.ICMF_PATROL_TOKEN;
    if (patrolSecret) {
      const auth = request.headers.get('authorization') || '';
      const headerToken = auth.startsWith('Bearer ') ? auth.slice(7).trim() : request.headers.get('x-icmf-patrol-token');
      if (headerToken === patrolSecret) return null;
    }
    const origin = request.headers.get('origin');
    if (origin && origin === url.origin) return null;
    // Allow local loopback CLI / cron calls without cross-origin header
    if (['127.0.0.1', 'localhost'].includes(url.hostname) && !origin) return null;
    return jsonResponse({ error: '请求未通过同源或调度令牌校验' }, 403);
  }

  async function handle(request, env = {}) {
    const url = new URL(request.url);
    const p = url.pathname;

    if (p === '/api/alerts/config') {
      if (request.method === 'GET') return jsonResponse(await readPublicConfig(env));
      if (request.method === 'PUT') {
        const denied = checkMutationAuth(request, url, env);
        if (denied) return denied;
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== 'object') return jsonResponse({ error: '配置格式无效' }, 400);
        return jsonResponse(await saveRawConfig(env, body));
      }
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    if (p === '/api/alerts/test') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
      const denied = checkMutationAuth(request, url, env);
      if (denied) return denied;
      const body = await request.json().catch(() => ({}));
      return jsonResponse(await sendTestAlert(env, { channel: body.channel || 'all' }));
    }

    if (p === '/api/alerts/patrol') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
      const denied = checkMutationAuth(request, url, env);
      if (denied) return denied;
      const body = await request.json().catch(() => ({}));
      return jsonResponse(
        await runPatrol(env, {
          force: Boolean(body.force),
          refreshTemperature: Boolean(body.refreshTemperature),
          temperatureScope: body.temperatureScope || 'priority',
        })
      );
    }

    if (p === '/api/briefing') {
      if (request.method !== 'GET') return jsonResponse({ error: 'Method not allowed' }, 405);
      const dateParam = url.searchParams.get('date');
      return jsonResponse(await readBriefing(env, dateParam));
    }

    if (p === '/api/briefing/generate') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
      const denied = checkMutationAuth(request, url, env);
      if (denied) return denied;
      const briefing = await generateBriefing(env);
      const { historyDates } = await readBriefing(env, briefing.dateET);
      return jsonResponse({ briefing, historyDates });
    }

    if (p === '/api/briefing/push') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
      const denied = checkMutationAuth(request, url, env);
      if (denied) return denied;
      const body = await request.json().catch(() => ({}));
      return jsonResponse(await pushBriefing(env, { dateET: body.dateET || null, force: true }));
    }

    return null;
  }

  return {
    readPublicConfig,
    saveRawConfig,
    generateBriefing,
    readBriefing,
    pushBriefing,
    runPatrol,
    sendTestAlert,
    handle,
  };
}
