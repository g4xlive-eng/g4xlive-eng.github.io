'use client';

import { useEffect, useState } from 'react';
import { Activity, BellRing, CalendarDays, ExternalLink, Newspaper, RefreshCw, Send, ShieldAlert, Sparkles, Thermometer, TrendingUp } from 'lucide-react';
import ImportanceStars from './importance-stars';
import './google-intelligence.css';

interface MacroMetric {
  id: string;
  name: string;
  category: string;
  frequency: string;
  stars: number;
  period: string;
  priorPeriod: string;
  actual: number | null;
  prior: number | null;
  delta: number | null;
  deltaUnit: string;
  secondaryMetric?: { label: string; value: string } | null;
  unit: string;
  signal: string;
  signalLabel: string;
  impactNote: string;
  sourceName: string;
  sourceUrl: string;
}

interface TickerTempCheck {
  ticker: string;
  name: string;
  temperature: number | null;
  stage: string;
  regimeNote: string;
}

interface BriefingEvent {
  id: string;
  date: string;
  time?: string;
  title: string;
  stars: 1 | 2 | 3 | 4 | 5;
  status?: string;
  summary?: string;
  watch?: string;
  tickers?: string[];
  sources?: { name: string; url: string }[];
  temperatureChecks?: TickerTempCheck[];
}

interface BriefingPayload {
  dateET: string;
  timeET: string;
  generatedAt: string;
  generatedAtBeijing: string;
  windowRange: { prior14d: string; todayET: string; next72h: string; next14d: string };
  sourceFreshness: {
    calendarUpdatedAt: string | null;
    catalystsUpdatedAt: string | null;
    macroUpdatedAt: string | null;
    temperatureAsOf: string;
  };
  synthesis: {
    engineLabel: string;
    headline: string;
    bullets: string[];
    riskNote: string;
  };
  environment: {
    asOf: string;
    score: number | null;
    previousScore: number | null;
    stage: string;
    summary: string;
    benchmarks: { ticker: string; name: string; weekReturn: number | null; monthReturn: number | null }[];
  };
  sectors: {
    id: string;
    name: string;
    benchmark: string;
    score: number | null;
    stage: string;
    weekReturn: number | null;
    relativeWeek: number | null;
    breadth: number | null;
  }[];
  macroHighlights: MacroMetric[];
  macroConsensusNotice?: string;
  upcomingHighStars: BriefingEvent[];
  recentCatalysts: BriefingEvent[];
  temperatureMovers: {
    ticker: string;
    name: string;
    sectorName: string;
    temperature: number | null;
    delta: number | null;
    stage: string;
    dayReturn: number | null;
    weekReturn: number | null;
    asOf: string;
  }[];
}

export default function PreMarketBriefing({
  onOpenTicker,
  onOpenCalendarSearch,
  onOpenPushSettings,
}: {
  onOpenTicker: (ticker: string) => void;
  onOpenCalendarSearch: (query: string, date?: string) => void;
  onOpenPushSettings: () => void;
}) {
  const [briefing, setBriefing] = useState<BriefingPayload | null>(null);
  const [historyDates, setHistoryDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<'' | 'generate' | 'macro' | 'push'>('');
  const [banner, setBanner] = useState<{ kind: 'info' | 'success' | 'warn'; text: string } | null>(null);

  const isStaticHost = process.env.NEXT_PUBLIC_STATIC_HOST === 'true';

  const loadBriefing = async (dateParam?: string) => {
    setLoading(true);
    try {
      let res: Response;
      if (isStaticHost) {
        res = await fetch(`/api-static/briefing.json?t=${Date.now()}`, { cache: 'no-store' });
      } else {
        const q = dateParam ? `?date=${encodeURIComponent(dateParam)}` : '';
        res = await fetch(`/api/briefing${q}`, { cache: 'no-store' });
        if (res.status === 404) res = await fetch(`/api-static/briefing.json?t=${Date.now()}`, { cache: 'no-store' });
      }
      if (!res.ok) throw new Error(`简报读取失败 (${res.status})`);
      const data = await res.json();
      setBriefing(data.briefing);
      setHistoryDates(data.historyDates || []);
      if (data.briefing?.dateET) setSelectedDate(data.briefing.dateET);
    } catch (err) {
      setBanner({ kind: 'warn', text: err instanceof Error ? err.message : '盘前简报服务暂不可用' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBriefing();
  }, []);

  const handleRegenerate = async () => {
    setBusyAction('generate');
    setBanner(null);
    try {
      if (isStaticHost) {
        await loadBriefing();
        setBanner({ kind: 'success', text: '已重新读取 GitHub Actions 云端自动构建的最新盘前简报快照。' });
        return;
      }
      const res = await fetch('/api/briefing/generate', { method: 'POST' });
      if (!res.ok) throw new Error(`生成失败 (${res.status})`);
      const data = await res.json();
      setBriefing(data.briefing);
      setHistoryDates(data.historyDates || []);
      setSelectedDate(data.briefing?.dateET || '');
      setBanner({ kind: 'success', text: `已重新生成 ${data.briefing?.dateET} 盘前简报（含最新日程、事件扫描与温度快照）。` });
    } catch (err) {
      setBanner({ kind: 'warn', text: err instanceof Error ? err.message : '重新生成失败' });
    } finally {
      setBusyAction('');
    }
  };

  const handleRefreshMacro = async () => {
    setBusyAction('macro');
    setBanner(null);
    try {
      if (isStaticHost) {
        await loadBriefing();
        setBanner({ kind: 'success', text: '已同步读取云端定时拉取的最新圣路易斯联储 FRED 官方宏观序列。' });
        return;
      }
      const macroRes = await fetch('/api/macro/refresh', { method: 'POST' });
      if (!macroRes.ok) throw new Error('FRED 宏观数据刷新失败');
      await handleRegenerate();
      setBanner({ kind: 'success', text: '已从圣路易斯联储 FRED 同步最新官方宏观实值并更新简报。' });
    } catch (err) {
      setBanner({ kind: 'warn', text: err instanceof Error ? err.message : '宏观同步失败' });
    } finally {
      setBusyAction('');
    }
  };

  const handlePushBriefing = async () => {
    setBusyAction('push');
    setBanner(null);
    try {
      if (isStaticHost) {
        onOpenPushSettings();
        return;
      }
      const res = await fetch('/api/briefing/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dateET: briefing?.dateET }),
      });
      const data = await res.json();
      if (data.ok) {
        const sentChannels = (data.results || []).filter((r: { status: string }) => r.status === 'sent').map((r: { channel: string }) => r.channel).join('、');
        setBanner({ kind: 'success', text: `盘前简报已推送至：${sentChannels}` });
      } else {
        const reason = data.results?.[0]?.detail || '未配置有效推送通道';
        setBanner({ kind: 'warn', text: `尚未发送：${reason}（可点击右上角「配置推送通道」填写 Google Chat 或微信凭证）` });
      }
    } catch (err) {
      setBanner({ kind: 'warn', text: err instanceof Error ? err.message : '推送请求失败' });
    } finally {
      setBusyAction('');
    }
  };

  const fmtPct = (v: number | null | undefined) => (v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`);

  return (
    <section className="gi-panel" aria-labelledby="briefing-heading">
      <header className="gi-header">
        <div>
          <h2 id="briefing-heading"><Newspaper size={28} />ICMF 美股盘前简报</h2>
          <p>
            回答“今天重点盯什么”：聚合市场环境温度、FRED 官方宏观实值/前值、未来 72 小时高星日程、近 14 天监管/SEC 扫描增量与股票池温度异动。
          </p>
        </div>
        <div className="gi-actions">
          {historyDates.length > 1 && (
            <select
              aria-label="历史盘前简报归档"
              className="gi-btn"
              value={selectedDate}
              onChange={e => {
                setSelectedDate(e.target.value);
                void loadBriefing(e.target.value);
              }}
            >
              {historyDates.map(d => (
                <option key={d} value={d}>{d} 美东归档</option>
              ))}
            </select>
          )}
          <button type="button" className="gi-btn" disabled={!!busyAction} onClick={() => void handleRefreshMacro()}>
            <RefreshCw size={16} className={busyAction === 'macro' ? 'gi-spin' : ''} />
            {busyAction === 'macro' ? '同步 FRED 中…' : '同步宏观实值'}
          </button>
          <button type="button" className="gi-btn" disabled={!!busyAction} onClick={() => void handleRegenerate()}>
            <Sparkles size={16} className={busyAction === 'generate' ? 'gi-spin' : ''} />
            {busyAction === 'generate' ? '研判生成中…' : '刷新今日简报'}
          </button>
          <button type="button" className="gi-btn primary" disabled={!!busyAction || !briefing} onClick={() => void handlePushBriefing()}>
            <Send size={16} />
            {busyAction === 'push' ? '推送中…' : '推送至 Google Chat / 微信'}
          </button>
          <button type="button" className="gi-btn accent" onClick={onOpenPushSettings}>
            <BellRing size={16} />配置推送通道
          </button>
        </div>
      </header>

      {banner && <div className={`gi-banner ${banner.kind}`} role="status">{banner.text}</div>}

      {loading && !briefing && <div className="gi-section">正在汇总官方日程、FRED 宏观序列与温度快照生成盘前简报…</div>}

      {briefing && (
        <>
          <div className="gi-freshness-strip" aria-label="各源独立核验时间">
            <span>美东交易基准日：<strong>{briefing.dateET}</strong>（回看 {briefing.windowRange.prior14d} ↔ 前瞻 {briefing.windowRange.next14d}）</span>
            <span>简报生成：<strong>{briefing.generatedAtBeijing}</strong></span>
            <span>常规盘温度截至：<strong>{briefing.sourceFreshness.temperatureAsOf}</strong></span>
            <span>研判引擎：<strong>{briefing.synthesis.engineLabel}</strong></span>
          </div>

          {/* 模块 1：今日主线与环境/板块温度 */}
          <section className="gi-section" aria-label="今日市场主线与板块温度">
            <div className="gi-section-head">
              <h3><TrendingUp size={21} />一、今日主线与市场温度总览</h3>
              <small>环境与板块温度基于常规盘五因子计算，不以新闻热度替代价格状态</small>
            </div>
            <div className="gi-mainline-box">
              <h4>{briefing.synthesis.headline}</h4>
              <ul>
                {briefing.synthesis.bullets.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
              <p className="gi-risk-discipline">风控纪律：{briefing.synthesis.riskNote}</p>
            </div>

            <div className="gi-sector-chips">
              {briefing.sectors.map(sec => (
                <button
                  key={sec.id}
                  type="button"
                  className="gi-sector-chip"
                  onClick={() => onOpenTicker(sec.benchmark)}
                >
                  <div>
                    <strong>{sec.name} ({sec.benchmark})</strong>
                    <small>{sec.stage} · 五日 {fmtPct(sec.weekReturn)} · 广度 {sec.breadth != null ? `${sec.breadth}%` : '待全池同步'}</small>
                  </div>
                  <span
                    className="gi-temp-pill"
                    data-hot={(sec.score ?? 0) >= 80}
                    data-cold={(sec.score ?? 50) <= 35}
                  >
                    {sec.score ?? '—'}分
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* 模块 2：FRED 官方宏观指标实值 / 前值 / 边际变化 */}
          <section className="gi-section" aria-label="FRED 官方宏观经济指标实值">
            <div className="gi-section-head">
              <h3><Activity size={21} />二、宏观核心指标：实际值 / 前值 / 边际变化（St. Louis Fed · FRED）</h3>
              <small>官方直连序列 · 保留统计期、单位与原始出处</small>
            </div>
            <div className="gi-table-wrap">
              <table className="gi-table">
                <thead>
                  <tr>
                    <th>宏观指标</th>
                    <th>最新统计期</th>
                    <th>实际值 (Actual)</th>
                    <th>前值 (Prior)</th>
                    <th>边际变化</th>
                    <th>辅助口径</th>
                    <th>状态判定</th>
                    <th>出处</th>
                  </tr>
                </thead>
                <tbody>
                  {briefing.macroHighlights.map(m => (
                    <tr key={m.id}>
                      <td>
                        <strong>{m.name}</strong>
                        <div><small className="muted">{m.frequency} · {m.impactNote}</small></div>
                      </td>
                      <td>{m.period}</td>
                      <td><strong>{m.actual ?? '—'}{m.unit}</strong></td>
                      <td>{m.prior ?? '—'}{m.unit}</td>
                      <td>
                        <strong>
                          {m.delta != null ? `${m.delta >= 0 ? '+' : ''}${m.delta} ${m.deltaUnit}` : '—'}
                        </strong>
                      </td>
                      <td>{m.secondaryMetric ? `${m.secondaryMetric.label}: ${m.secondaryMetric.value}` : '—'}</td>
                      <td><span className={`gi-signal-tag ${m.signal}`}>{m.signalLabel}</span></td>
                      <td>
                        <a href={m.sourceUrl} target="_blank" rel="noreferrer">
                          FRED <ExternalLink size={13} />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {briefing.macroConsensusNotice && (
              <p className="muted" style={{ marginTop: 10, marginBottom: 0, fontSize: '0.9em' }}>
                口径边界：{briefing.macroConsensusNotice}
              </p>
            )}
          </section>

          {/* 模块 3：今日及未来高星催化排期（带温度交叉核验） */}
          <section className="gi-section" aria-label="即将到来的高星事件与财报">
            <div className="gi-section-head">
              <h3><CalendarDays size={21} />三、今日及近期 4/5 星重磅日程（含个股温度交叉核验）</h3>
              <small>重点识别“过热区防利好兑现”与“冰冻区看利空不跌”</small>
            </div>
            {briefing.upcomingHighStars.length === 0 ? (
              <p className="muted">未来 72 小时至 14 天内暂无已确认的 4/5 星排期事件，可在周期日历核对完整月度窗口。</p>
            ) : (
              <div className="gi-cards-grid">
                {briefing.upcomingHighStars.map(ev => (
                  <article key={ev.id} className={`gi-event-card importance-${ev.stars}`}>
                    <div className="gi-event-card-top">
                      <span>美东 <strong>{ev.date}</strong> {ev.time || ''} · {ev.status || '已排期'}</span>
                      <ImportanceStars stars={ev.stars} compact />
                    </div>
                    <h4>{ev.title}</h4>
                    {ev.temperatureChecks && ev.temperatureChecks.length > 0 && (
                      <>
                        <div className="gi-ticker-badges">
                          {ev.temperatureChecks.map(t => (
                            <button key={t.ticker} type="button" className="gi-ticker-badge" onClick={() => onOpenTicker(t.ticker)}>
                              {t.ticker} · {t.temperature ?? '—'}分 ({t.stage})
                            </button>
                          ))}
                        </div>
                        <p><ShieldAlert size={14} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />{ev.temperatureChecks[0].regimeNote}</p>
                      </>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                      {ev.sources?.[0]?.url ? (
                        <a href={ev.sources[0].url} target="_blank" rel="noreferrer">
                          {ev.sources[0].name || '官方出处'} <ExternalLink size={13} />
                        </a>
                      ) : <span />}
                      <button type="button" className="gi-btn" style={{ padding: '4px 10px' }} onClick={() => onOpenCalendarSearch(ev.title.slice(0, 10), ev.date)}>
                        在日历定位
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* 模块 4：近 14 天 SEC 8-K / 国会听证 / 法案 / BIS 芯片规则扫描 */}
          <section className="gi-section" aria-label="近期政策与SEC扫描增量">
            <div className="gi-section-head">
              <h3><BellRing size={21} />四、近 14 天 SEC 异常披露 / 国会法案 / BIS 规则扫描增量</h3>
              <small>每条均附原始官方回链，可追溯核验</small>
            </div>
            <div className="gi-cards-grid">
              {briefing.recentCatalysts.map(cat => (
                <article key={cat.id} className={`gi-event-card importance-${cat.stars}`}>
                  <div className="gi-event-card-top">
                    <span>{cat.date} {cat.time ? `${cat.time} ET` : ''} · <strong>{cat.status}</strong></span>
                    <ImportanceStars stars={cat.stars} compact />
                  </div>
                  <h4>{cat.title}</h4>
                  <p>{cat.summary}</p>
                  {cat.watch && <p><strong>继续观察：</strong>{cat.watch}</p>}
                  <div className="gi-ticker-badges">
                    {(cat.temperatureChecks?.length
                      ? cat.temperatureChecks.map(t => ({ ticker: t.ticker, label: `${t.ticker} (${t.temperature ?? '—'}分·${t.stage})` }))
                      : (cat.tickers || []).map(tk => ({ ticker: tk, label: tk }))
                    ).map(item => (
                      <button key={item.ticker} type="button" className="gi-ticker-badge" onClick={() => onOpenTicker(item.ticker)}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
                    {(cat.sources || []).map(src => (
                      <a key={src.url} href={src.url} target="_blank" rel="noreferrer">
                        {src.name} <ExternalLink size={13} />
                      </a>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* 模块 5：股票池显著温度异动雷达 */}
          <section className="gi-section" aria-label="股票池显著温度异动">
            <div className="gi-section-head">
              <h3><Thermometer size={21} />五、美股股票池显著温度迁移与极端状态雷达</h3>
              <small>筛选温差 ≥ 5分、单日常规盘波动 ≥ 3% 或处于过热(≥82)/冰冻(≤28)极值标的</small>
            </div>
            <div className="gi-table-wrap">
              <table className="gi-table">
                <thead>
                  <tr>
                    <th>代码 / 名称</th>
                    <th>所属板块</th>
                    <th>当前温度</th>
                    <th>较前值温差</th>
                    <th>所处阶段</th>
                    <th>单日常规盘</th>
                    <th>五日累计</th>
                    <th>行情截至日</th>
                  </tr>
                </thead>
                <tbody>
                  {briefing.temperatureMovers.map(m => (
                    <tr key={m.ticker}>
                      <td>
                        <button type="button" className="gi-ticker-badge" onClick={() => onOpenTicker(m.ticker)}>
                          <strong>{m.ticker}</strong> · {m.name}
                        </button>
                      </td>
                      <td>{m.sectorName}</td>
                      <td>
                        <span className="gi-temp-pill" data-hot={(m.temperature ?? 0) >= 80} data-cold={(m.temperature ?? 50) <= 35}>
                          {m.temperature ?? '—'}
                        </span>
                      </td>
                      <td><strong>{m.delta != null ? `${m.delta > 0 ? '+' : ''}${m.delta}` : '—'}</strong></td>
                      <td>{m.stage}</td>
                      <td>{fmtPct(m.dayReturn)}</td>
                      <td>{fmtPct(m.weekReturn)}</td>
                      <td>{m.asOf}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </section>
  );
}
