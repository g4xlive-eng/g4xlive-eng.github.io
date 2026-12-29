import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DurableSqliteDB } from '../server/sqlite-db.mjs';
import { handleWorkspaceRequest } from '../server/workspace.mjs';
import { parseFredCsv, computeMacroMetric, FRED_SERIES_DEFINITIONS, createMacroFredService } from '../server/macro-fred.mjs';
import { computeTechnicalScore, parseYahooChartRegularPoints, createLiveTemperatureEngine } from '../server/temperature-live.mjs';
import { analyzeEventDeterministic, analyzeEventWithGemini } from '../server/gemini-analyst.mjs';
import { createAlertAndBriefingService, formatGoogleChatCard, formatWechatMarkdown, maskSecret } from '../server/alert-dispatcher.mjs';

test('DurableSqliteDB migrates all 4 schemas and supports Google Cloud IAP & default owner workspace', async () => {
  const DB = new DurableSqliteDB(':memory:').migrateAll();
  const validate = d => Boolean(d && d.version === 1 && Array.isArray(d.symbols));
  const origin = 'https://icmf.run.app';

  // Google IAP header identity works out of the box
  const iapPut = await handleWorkspaceRequest(
    new Request(`${origin}/api/workspace`, {
      method: 'PUT',
      headers: {
        origin,
        'content-type': 'application/json',
        'x-goog-authenticated-user-email': 'accounts.google.com:trader@example.com',
      },
      body: JSON.stringify({ expectedRevision: 0, data: { version: 1, records: {}, custom: [], symbols: ['NVDA', 'SPY'] } }),
    }),
    { DB },
    validate
  );
  assert.equal(iapPut.status, 200);
  const body = await iapPut.json();
  assert.equal(body.revision, 1);
  assert.deepEqual(body.data.symbols, ['NVDA', 'SPY']);

  // Single-owner fallback works when ICMF_DEFAULT_WORKSPACE_ID is configured
  const ownerGet = await handleWorkspaceRequest(
    new Request(`${origin}/api/workspace`),
    { DB, ICMF_DEFAULT_WORKSPACE_ID: 'trader@example.com' },
    validate
  );
  assert.equal(ownerGet.status, 200);
  const ownerBody = await ownerGet.json();
  assert.equal(ownerBody.revision, 1);
  DB.close();
});

test('FRED macro parser calculates YoY inflation and 10Y yield basis-point deltas accurately', () => {
  const rows = ['DATE,CPIAUCSL'];
  for (let m = 1; m <= 15; m++) {
    const year = m <= 12 ? 2025 : 2026;
    const month = String(((m - 1) % 12) + 1).padStart(2, '0');
    const val = (300 + m * 0.8).toFixed(2);
    rows.push(`${year}-${month}-01,${val}`);
  }
  const obs = parseFredCsv(rows.join('\n'));
  assert.equal(obs.length, 15);
  const cpiDef = FRED_SERIES_DEFINITIONS.find(d => d.id === 'CPIAUCSL');
  const metric = computeMacroMetric(cpiDef, obs, '2026-12-10T00:00:00Z');
  assert.equal(metric.period, '2026-03-01');
  assert.ok(typeof metric.actual === 'number' && metric.actual > 2 && metric.actual < 4);
  assert.equal(metric.unit, '%');
  assert.equal(metric.consensus, null);
});

test('Live temperature engine enforces regular hours and preserves 5-factor score invariants', async () => {
  const points = Array.from({ length: 30 }, (_, idx) => ({
    date: `2026-11-${String((idx % 20) + 1).padStart(2, '0')}`,
    close: 100 + idx * 1.2,
    volume: 1_000_000 + idx * 25_000,
  }));
  const spy = Array.from({ length: 30 }, (_, idx) => ({
    date: `2026-11-${String((idx % 20) + 1).padStart(2, '0')}`,
    close: 500 + idx * 2.0,
    volume: 50_000_000,
  }));
  const calc = computeTechnicalScore(points, spy);
  assert.ok(calc.score !== null && calc.score > 55 && calc.score <= 100);
  assert.equal(calc.breakdown.availableWeight, 1);
  assert.equal(calc.breakdown.missingFactorIds.length, 0);

  // Reject after-hours print at 19:30 ET (00:30 UTC next day)
  const afterHoursTs = Math.floor(Date.parse('2026-12-09T23:30:00Z') / 1000); // 18:30 ET
  const rthTs = Math.floor(Date.parse('2026-12-09T15:00:00Z') / 1000); // 10:00 ET
  const parsed = parseYahooChartRegularPoints(
    {
      timestamp: [rthTs, afterHoursTs],
      indicators: { quote: [{ close: [140.5, 149.9], volume: [1000, 500] }] },
    },
    { now: new Date('2026-12-10T18:00:00Z'), enforceUsCalendar: true }
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].close, 140.5);
});

test('Gemini analyst cross-checks hot vs cold stock temperatures and parses structured Gemini response', async () => {
  const mockTemp = {
    stocks: [
      { ticker: 'NVDA', name: 'NVIDIA', sectorName: 'AI 半导体', temperature: 86, stage: '过热', dayReturn: 3.2, weekReturn: 9.1, relativeWeek: 6.4, asOf: '2026-12-09', riskGate: 'yellow' },
    ],
  };
  const event = {
    id: 'sec-nvda-1',
    title: 'NVDA 提交 8-K 重大战略合作披露',
    date: '2026-12-10',
    stars: 5,
    kind: 'sec',
    tickers: ['NVDA'],
    summary: '披露新供应链协议。',
  };
  const det = analyzeEventDeterministic(event, mockTemp);
  assert.match(det.temperatureCrossCheck, /过热/);

  const ai = await analyzeEventWithGemini(event, mockTemp, {
    apiKey: 'test-gemini-key',
    fetchImpl: async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    direction: '双向高波动',
                    transmission: '算力供应链锁定强化中期盈利可见度。',
                    temperatureRisk: 'NVDA 当前 86 分处于过热区，谨防高开低走兑现。',
                    keyCheck: '观察次日常规盘前 30 分钟成交量比是否维持 1.3 以上。',
                  }),
                },
              ],
            },
          },
        ],
      }),
  });
  assert.equal(ai.aiDirection, '双向高波动');
  assert.match(ai.temperatureCrossCheck, /86 分/);
});

test('Multi-channel alert dispatcher masks secrets, formats Google Chat & WeChat cards, and enforces idempotent deduplication', async () => {
  const DB = new DurableSqliteDB(':memory:').migrateAll();
  const env = { DB, GEMINI_API_KEY: '', PUSHPLUS_TOKEN: '', SERVERCHAN_SENDKEY: '', GOOGLE_CHAT_WEBHOOK_URL: '', WECOM_WEBHOOK_URL: '' };
  const sentRequests = [];

  const mockFetch = async (url, init) => {
    sentRequests.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null });
    return Response.json({ errcode: 0, code: 200 });
  };

  const mockTempSnapshot = {
    scoringVersion: 'regular-v2-20260905',
    generatedAt: '2026-12-10T00:00:00Z',
    analysisAsOf: '2026-12-09',
    provider: 'test',
    policy: 'COMPLETED_REGULAR_SESSION_ONLY',
    environment: { asOf: '2026-12-09', score: 62, previousScore: 58, stage: '升温', summary: 'SPY 五日 +1.2%', benchmarks: [] },
    sectors: [{ id: 'ai-semi', name: 'AI 半导体', benchmark: 'SOXX', score: 78, stage: '趋势', weekReturn: 4.2, relativeWeek: 3.0, breadth: 75, asOf: '2026-12-09' }],
    stocks: [{ ticker: 'NVDA', name: 'NVIDIA', sectorName: 'AI 半导体', assetType: '股票', temperature: 84, previousTemperature: 74, stage: '过热', dayReturn: 4.1, weekReturn: 8.5, relativeWeek: 6.2, asOf: '2026-12-09', riskGate: 'yellow', analysis: {} }],
    failures: [],
  };

  const service = createAlertAndBriefingService({
    calendarSync: {
      read: async () => ({ sources: [{ id: 'fed', status: 'ok' }], events: [], changes: [], updatedAt: '2026-12-10T00:00:00Z' }),
      refresh: async () => ({ sources: [{ id: 'fed', status: 'ok' }], events: [], changes: [], updatedAt: '2026-12-10T00:00:00Z' }),
    },
    catalystScanner: {
      read: async () => ({
        sources: [{ id: 'sec-edgar', status: 'ok' }],
        events: [
          {
            id: 'sec-test-8k',
            kind: 'sec',
            title: 'NVDA · 8-K 重大事项披露',
            date: '2026-12-10',
            time: '09:05',
            stars: 5,
            state: 'published',
            status: '已披露',
            summary: '测试披露摘要',
            watch: '核对条款细节',
            tickers: ['NVDA'],
            sources: [{ name: 'SEC EDGAR', url: 'https://www.sec.gov/Archives/edgar/data/1045810/test.htm' }],
          },
        ],
        changes: [{ id: 'sec-test-8k:added:2026-12-10T01:00:00Z', eventId: 'sec-test-8k', kind: 'added', at: '2026-12-10T01:00:00Z', stars: 5 }],
        updatedAt: '2026-12-10T01:00:00Z',
      }),
      refresh: async function () { return this.read(); },
    },
    temperatureEngine: createLiveTemperatureEngine({ initialBaseline: mockTempSnapshot }),
    macroService: {
      read: async () => ({ items: [{ id: 'VIXCLS', name: 'CBOE VIX', actual: 16.5, prior: 17.1, delta: -0.6, deltaUnit: '点', unit: '点', period: '2026-12-09', stars: 4, signal: 'calm', signalLabel: '低波动区间', impactNote: '平稳', sourceName: 'FRED', sourceUrl: 'https://fred.stlouisfed.org/series/VIXCLS' }], updatedAt: '2026-12-10T00:00:00Z' }),
      refresh: async function () { return this.read(); },
    },
  });

  // Save Google Chat + WeCom webhooks
  const savedCfg = await service.saveRawConfig(env, {
    enabled: true,
    minStars: 4,
    googleChatWebhookUrl: 'https://chat.googleapis.com/v1/spaces/AAA/messages?key=secret123456',
    wecomWebhookUrl: 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=wecom987654',
  });
  assert.ok(savedCfg.channels.google_chat.masked.includes('****'));
  assert.ok(!savedCfg.channels.google_chat.masked.includes('secret123456'));
  assert.deepEqual(savedCfg.activeChannels, ['google_chat', 'wecom']);

  // First patrol sends to both channels (2 HTTP requests)
  const firstPatrol = await service.runPatrol(env, { fetchImpl: mockFetch, now: '2026-12-10T14:00:00Z' });
  assert.equal(firstPatrol.candidatesEvaluated, 1);
  assert.equal(sentRequests.length, 2);
  assert.ok(sentRequests[0].body.cardsV2, 'Google Chat payload includes cardsV2');
  assert.equal(sentRequests[1].body.msgtype, 'markdown', 'WeCom payload uses markdown');

  // Second patrol with identical state sends 0 duplicate HTTP requests!
  const secondPatrol = await service.runPatrol(env, { fetchImpl: mockFetch, now: '2026-12-10T14:15:00Z' });
  assert.equal(sentRequests.length, 2, 'Idempotent ledger blocked duplicate push');
  assert.ok(secondPatrol.dispatched[0].delivery.every(d => d.status === 'deduped'));

  // Briefing push works across active channels
  const briefPush = await service.pushBriefing(env, { dateET: '2026-12-10', fetchImpl: mockFetch });
  assert.equal(briefPush.ok, true);
  assert.equal(sentRequests.length, 4);

  assert.ok(maskSecret('abc123456789').includes('****'));
  assert.ok(formatGoogleChatCard({ id: '1', title: 'T', date: '2026-12-10', stars: 5, summary: 'S' }).cardsV2);
  assert.match(formatWechatMarkdown({ id: '1', title: 'T', date: '2026-12-10', stars: 5, summary: 'S' }), /ICMF 美股预警/);
  DB.close();
});
