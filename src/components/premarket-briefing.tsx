'use client';

import { useEffect, useState } from 'react';
import { Activity, BellRing, CalendarDays, Compass, ExternalLink, Newspaper, RefreshCw, Send, ShieldAlert, Sparkles, Thermometer, TrendingUp } from 'lucide-react';
import { resolveEventUpdate, type EventChangeKind, type EventUpdateInfo } from '@/lib/event-updates';
import { getSeasonalContext } from '@/lib/seasonality-events';
import ImportanceStars from './importance-stars';
import NewCircleBadge from './new-circle-badge';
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
  updatedAt?: string;
  changeKind?: EventChangeKind;
}

interface FocusWatchStock {
  ticker: string;
  name: string;
  label: string;
  theme: string;
  asOf: string;
  price: number | null;
  dayReturn: number | null;
  weekReturn: number | null;
  relativeWeek: number | null;
  temperature: number | null;
  previousTemperature: number | null;
  stage: string;
  direction: string;
  latestEvents: BriefingEvent[];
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
  focusWatchlist?: FocusWatchStock[];
  insiderBuys?: BriefingEvent[];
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
  updateIndex,
}: {
  onOpenTicker: (ticker: string) => void;
  onOpenCalendarSearch: (query: string, date?: string) => void;
  onOpenPushSettings?: () => void;
  updateIndex?: Map<string, EventUpdateInfo>;
}) {
  const [briefing, setBriefing] = useState<BriefingPayload | null>(null);
  const [historyDates, setHistoryDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<'' | 'generate' | 'macro'>('');
  const [banner, setBanner] = useState<{ kind: 'info' | 'success' | 'warn'; text: string } | null>(null);
  const getEvUpdate = (ev: BriefingEvent) =>
    briefing?.dateET ? resolveEventUpdate({ ...ev, kind: 'filing' }, briefing.dateET, updateIndex) : null;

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
        setBanner({ kind: 'success', text: '已重新读取云端最新盘前简报、重点公司与高管增持快照。' });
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
        setBanner({ kind: 'success', text: '已同步读取最新圣路易斯联储 FRED 官方宏观序列。' });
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

  const fmtPct = (v: number | null | undefined) => (v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`);

  return (
    <section className="gi-panel" aria-labelledby="briefing-heading">
      <header className="gi-header">
        <div>
          <h2 id="briefing-heading"><Newspaper size={28} />ICMF 美股盘前简报</h2>
          <p>
            聚焦网页一站式盯盘：聚合 ANT / SPCX / TSLA 重点动态、高管公开市场真金白银增持（仅 Code P 买入）、FRED 官方宏观实值与全市场常规盘温度。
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
          <button type="button" className="gi-btn primary" disabled={!!busyAction} onClick={() => void handleRegenerate()}>
            <Sparkles size={16} className={busyAction === 'generate' ? 'gi-spin' : ''} />
            {busyAction === 'generate' ? '刷新中…' : '刷新最新简报'}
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

          {/* 专项模块 A：ANT / SPCX / TSLA 重点标的追踪 */}
          {briefing.focusWatchlist && briefing.focusWatchlist.length > 0 && (
            <section className="gi-section" aria-label="重点标的 ANT SPCX TSLA 专项追踪">
              <div className="gi-section-head">
                <h3><Sparkles size={21} />重点标的专项盯盘：ANT · SPCX · TSLA</h3>
                <small>实时关联常规盘五因子温度、SEC 8-K / 13G 重大披露与联邦行业监管</small>
              </div>
              <div className="gi-focus-trio">
                {briefing.focusWatchlist.map(fw => (
                  <article key={fw.ticker} className="gi-focus-card">
                    <div className="gi-focus-card-head">
                      <div>
                        <span className="gi-focus-symbol">{fw.ticker}</span>
                        <strong>{fw.name}</strong>
                        <small>{fw.theme}</small>
                      </div>
                      <div className="gi-focus-price-col">
                        <b>{fw.price != null ? `$${fw.price.toFixed(2)}` : '—'}</b>
                        <small>单日 {fmtPct(fw.dayReturn)} · 5日 {fmtPct(fw.weekReturn)}</small>
                        <span
                          className="gi-temp-pill"
                          data-hot={(fw.temperature ?? 0) >= 80}
                          data-cold={(fw.temperature ?? 50) <= 35}
                        >
                          温度 {fw.temperature ?? '—'}分 · {fw.stage}
                        </span>
                      </div>
                    </div>
                    <ul className="gi-focus-events">
                      {fw.latestEvents.length > 0 ? fw.latestEvents.map(ev => (
                        <li key={ev.id}>
                          <div>
                            <time>{ev.date}</time>
                            <strong>{ev.title}{getEvUpdate(ev) && <> <NewCircleBadge info={getEvUpdate(ev)} compact /></>}</strong>
                          </div>
                          <p>{ev.summary}</p>
                          {ev.sources?.[0]?.url && (
                            <a href={ev.sources[0].url} target="_blank" rel="noreferrer">
                              {ev.sources[0].name} <ExternalLink size={12} />
                            </a>
                          )}
                        </li>
                      )) : (
                        <li><p className="muted">近期暂无新增异常 SEC 披露</p></li>
                      )}
                    </ul>
                    <div className="gi-focus-foot">
                      <button type="button" className="gi-btn" onClick={() => onOpenTicker(fw.ticker)}>
                        查看 {fw.ticker} 温度曲线
                      </button>
                      <button type="button" className="gi-btn" onClick={() => onOpenCalendarSearch(fw.ticker)}>
                        在日历筛选 {fw.ticker}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* 专项模块 B：高管公开市场增持雷达（仅 Code P 现金买入，剔除减持） */}
          {briefing.insiderBuys && briefing.insiderBuys.length > 0 && (
            <section className="gi-section" aria-label="高管与董事公开市场真金白银增持雷达">
              <div className="gi-section-head">
                <h3><TrendingUp size={21} />高管与董事公开市场增持雷达（仅 SEC Form 4 Code P 现金买入）</h3>
                <small>已严格剔除一切高管减持 (Code S)、期权/RSU 行权 (Code M) 与扣税卖股噪音</small>
              </div>
              <div className="gi-cards-grid">
                {briefing.insiderBuys.map(buy => (
                  <article key={buy.id} className={`gi-event-card gi-insider-card importance-${buy.stars}`}>
                    <div className="gi-event-card-top">
                      <span>美东 <strong>{buy.date}</strong> · <strong style={{ color: '#146c43' }}>{buy.status}</strong></span>
                      <ImportanceStars stars={buy.stars} compact />
                    </div>
                    <h4>{buy.title}{getEvUpdate(buy) && <> <NewCircleBadge info={getEvUpdate(buy)} /></>}</h4>
                    <p>{buy.summary}</p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                      <div className="gi-ticker-badges">
                        {(buy.temperatureChecks?.length
                          ? buy.temperatureChecks.map(t => ({ ticker: t.ticker, label: `${t.ticker} · 当前温度 ${t.temperature ?? '—'}分 (${t.stage})` }))
                          : (buy.tickers || []).map(tk => ({ ticker: tk, label: tk }))
                        ).map(item => (
                          <button key={item.ticker} type="button" className="gi-ticker-badge" onClick={() => onOpenTicker(item.ticker)}>
                            {item.label}
                          </button>
                        ))}
                      </div>
                      <div style={{ display: 'flex', gap: 10 }}>
                        {(buy.sources || []).slice(0, 1).map(src => (
                          <a key={src.url} href={src.url} target="_blank" rel="noreferrer">
                            {src.name} <ExternalLink size={13} />
                          </a>
                        ))}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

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

            {(() => {
              const sCtx = getSeasonalContext(briefing.dateET);
              return (
                <div className="gi-seasonal-box" aria-label="美股季节性与主力席位流动性特征">
                  <div className="gi-seasonal-head">
                    <strong><Compass size={17} />季节性与主力资金背景（{sCtx.monthProfile.name}）</strong>
                    <span>{sCtx.monthProfile.deskState}</span>
                  </div>
                  <p>{sCtx.activeRegime ? `当前所处阶段：${sCtx.activeRegime.title}（${sCtx.activeRegime.stages.during.start} — ${sCtx.activeRegime.stages.during.end}）。${sCtx.activeRegime.description}` : sCtx.monthProfile.summary}</p>
                  {sCtx.nextDeskMilestone && (
                    <div className="gi-seasonal-next">
                      <span>
                        <strong>下一主力关键节点（{sCtx.nextDeskMilestone.date}{sCtx.daysToNextMilestone != null ? ` · ${sCtx.daysToNextMilestone}个交易日后` : ''}）：</strong>
                        {sCtx.nextDeskMilestone.title}（{sCtx.nextDeskMilestone.importance}★）
                      </span>
                      <button
                        type="button"
                        className="gi-btn"
                        onClick={() => onOpenCalendarSearch(sCtx.nextDeskMilestone!.title.slice(0, 8), sCtx.nextDeskMilestone!.date)}
                      >
                        在日历定位 {sCtx.nextDeskMilestone.date}
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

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

          {/* 模块 3：未发生 · 即将到来的高星催化排期（按临近正序） */}
          <section className="gi-section" aria-label="即将到来的高星事件与财报">
            <div className="gi-section-head">
              <h3><CalendarDays size={21} />三、即将到来 · 未来 14 天待发生重磅排期（按临近日期正序）</h3>
              <small>仅包含尚未发生的未来排期 · 重点识别“过热区防利好兑现”与“冰冻区看利空不跌”</small>
            </div>
            {briefing.upcomingHighStars.length === 0 ? (
              <p className="muted">未来 14 天内暂无已确认的 4/5 星法定排期事件，可在事件日历核对完整月度窗口。</p>
            ) : (
              <div className="gi-cards-grid">
                {briefing.upcomingHighStars.map(ev => (
                  <article key={ev.id} className={`gi-event-card is-upcoming importance-${ev.stars}`}>
                    <div className="gi-event-card-top">
                      <span><b className="catalyst-phase-pill upcoming">待发生</b> 美东 <strong>{ev.date}</strong> {ev.time || ''} · {ev.status || '已排期'}</span>
                      <ImportanceStars stars={ev.stars} compact />
                    </div>
                    <h4>{ev.title}{getEvUpdate(ev) && <> <NewCircleBadge info={getEvUpdate(ev)} /></>}</h4>
                    {ev.summary && <p>{ev.summary}</p>}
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

          <div className="catalyst-timeline-divider" role="separator" aria-label="待发生排期与已发生事件分界线">
            <span className="divider-line" />
            <span className="divider-badge">
              美东今日基准线 {briefing.dateET} · 上方为待发生排期（由近及远正序） ／ 下方为已发生落地事件（由新到旧倒序）
            </span>
            <span className="divider-line" />
          </div>

          {/* 模块 4：已发生 · 近 21 天 SEC 8-K / 国会表决 / BIS 规则落地（按最新倒序） */}
          <section className="gi-section" aria-label="近期已发生政策与SEC扫描增量">
            <div className="gi-section-head">
              <h3><BellRing size={21} />四、已发生 · 近 21 天 SEC 重大披露 / 国会表决 / 监管落地（按最新时间倒序）</h3>
              <small>仅包含已落地事实 · 每条均附原始官方回链</small>
            </div>
            <div className="gi-cards-grid">
              {briefing.recentCatalysts.map(cat => (
                <article key={cat.id} className={`gi-event-card is-occurred importance-${cat.stars}`}>
                  <div className="gi-event-card-top">
                    <span><b className="catalyst-phase-pill occurred">已发生</b> {cat.date} {cat.time ? `${cat.time} ET` : ''} · <strong>{cat.status}</strong></span>
                    <ImportanceStars stars={cat.stars} compact />
                  </div>
                  <h4>{cat.title}{getEvUpdate(cat) && <> <NewCircleBadge info={getEvUpdate(cat)} /></>}</h4>
                  <p>{cat.summary}</p>
                  {cat.watch && <p className="muted"><strong>跟踪要点：</strong>{cat.watch}</p>}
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
