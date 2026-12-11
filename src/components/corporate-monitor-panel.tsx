'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, ExternalLink, Search } from 'lucide-react';
import type { CalendarEvent } from '@/types';
import { CORPORATE_COVERAGE, CORPORATE_WATCHLIST, corporateEventCluster, corporateSessionLabel, generateCorporateEvents, getCompanyResearch, getMonthlyEarningsResearch, isRoutineCorporateActivity } from '@/lib/corporate-events';

interface CorporateMonitorPanelProps {
  today: string;
  onOpenEvent: (event: CalendarEvent) => void;
  onFilterTicker: (ticker: string, month?: string) => void;
}
const scopes = { market: '跨行业传导', sector: '行业核心', company: '公司或细分领域' };
function shiftMonth(month: string, amount: number) { const date = new Date(`${month}-01T12:00:00Z`); date.setUTCMonth(date.getUTCMonth() + amount); return date.toISOString().slice(0, 7); }
function kindOf(event: CalendarEvent) { return event.corporate?.kind || (event.ruleId?.endsWith('-earnings') ? 'earnings' : event.ruleId?.endsWith('-call') ? 'call' : event.ruleId?.endsWith('-revenue') ? 'revenue' : 'activity'); }
function isFinancial(event: CalendarEvent) { return ['earnings', 'call'].includes(kindOf(event)); }
function grouped(events: CalendarEvent[]) {
  const map = new Map<string, CalendarEvent>();
  for (const event of events) { const key = corporateEventCluster(event) || event.id; const current = map.get(key); if (!current || (kindOf(event) === 'earnings' && kindOf(current) === 'call')) map.set(key, event); }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
}
function eventTime(event: CalendarEvent) { return corporateSessionLabel(event); }
function SignalStars({ ticker }: { ticker: string }) {
  const research = getCompanyResearch(ticker);
  return <div className="corporate-signal-stars">{([['市场传导', research.marketStars], ['行业传导', research.sectorStars]] as const).map(([label, value]) => <span key={label} aria-label={`${label}${value}星，研究分档`}>{label}<b>{'★'.repeat(value)}<i>{'☆'.repeat(5 - value)}</i></b></span>)}</div>;
}

export default function CorporateMonitorPanel({ today, onOpenEvent, onFilterTicker }: CorporateMonitorPanelProps) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [search, setSearch] = useState('');
  const [coverage, setCoverage] = useState('all');
  const [group, setGroup] = useState('all');
  const [showActivities, setShowActivities] = useState(false);
  const [expandedMonth, setExpandedMonth] = useState('');
  const year = Number(today.slice(0, 4));
  const upcoming = useMemo(() => [year, year + 1, year + 2].flatMap(generateCorporateEvents).filter(event => event.date >= today), [year, today]);
  const monthly = useMemo(() => getMonthlyEarningsResearch(month), [month]);
  const plan = useMemo(() => Array.from({ length: 12 }, (_, index) => getMonthlyEarningsResearch(shiftMonth(today.slice(0, 7), index))), [today]);
  const confirmed = grouped(monthly.confirmed.filter(event => !isRoutineCorporateActivity(event)));
  const activities = grouped(generateCorporateEvents(Number(month.slice(0, 4))).filter(event => event.date.startsWith(month) && isRoutineCorporateActivity(event)));
  const groups = [...new Set(CORPORATE_WATCHLIST.map(company => company.group))];
  const query = search.trim().toLowerCase();
  const nextFinancial = new Map(CORPORATE_WATCHLIST.map(company => [company.ticker, upcoming.find(event => event.symbols.includes(company.ticker) && isFinancial(event))]));
  const matches = (ticker: string) => { const c = CORPORATE_WATCHLIST.find(item => item.ticker === ticker); return !!c && (group === 'all' || c.group === group) && (!query || `${c.ticker} ${c.name} ${c.group} ${c.role} ${c.focus.join(' ')}`.toLowerCase().includes(query)); };
  const companies = CORPORATE_WATCHLIST.filter(c => matches(c.ticker) && (coverage === 'all' || (coverage === 'confirmed' ? !!nextFinancial.get(c.ticker) : !nextFinancial.get(c.ticker))));
  const weekEnd = new Date(`${today}T12:00:00Z`); weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
  const isNextWeek = (event: CalendarEvent) => event.date >= today && event.date < weekEnd.toISOString().slice(0, 10);
  const visibleConfirmed = confirmed.filter(event => event.symbols.some(matches)).sort((a, b) => {
    const upcomingFirst = Number(isNextWeek(b)) - Number(isNextWeek(a));
    if (upcomingFirst) return upcomingFirst;
    if (isNextWeek(a) && isNextWeek(b)) { const rank = (event: CalendarEvent) => { const research = getCompanyResearch(event.symbols[0]); return research.sectorStars * 2 + research.marketStars; }; return rank(b) - rank(a) || a.date.localeCompare(b.date); }
    return a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '');
  });
  const displayedConfirmed = expandedMonth === month ? visibleConfirmed : visibleConfirmed.slice(0, 8);
  const pending = monthly.pending.filter(c => matches(c.ticker));
  function moveMonth(amount: number) { const next = shiftMonth(month, amount); if (next >= '2025-01' && next <= '2030-12') setMonth(next); }

  return <div className="corporate-monitor">
    <header className="corporate-intro"><div><h1>月度财报与行业线索</h1><p>先看财报与经营指引，再核对产业链传导。常规开发者大会与券商会议作为补充资料，默认收起。</p></div><div className="corporate-counts"><div><b>{confirmed.length}</b><span>本月已核实财报／经营节点</span></div><div><b>{monthly.pending.length}</b><span>本月研究 · 排期待核验</span></div><div><b>{CORPORATE_WATCHLIST.length}</b><span>持续研究公司</span></div></div></header>
    <div className="corporate-source-note"><Check size={19}/><div><strong>资料核验 {CORPORATE_COVERAGE.verifiedAt} · 排期按美东日期显示</strong><p>{CORPORATE_COVERAGE.note}</p></div></div>

    <section className="corporate-selected-month">
      <header className="corporate-month-heading"><div><h2>{month.replace('-', ' 年 ')} 月</h2></div><div className="corporate-month-controls"><button aria-label="上一个研究月" onClick={() => moveMonth(-1)} disabled={month <= '2025-01'}><ChevronLeft size={20}/></button><input aria-label="选择财报研究月份" type="month" min="2025-01" max="2030-12" value={month} onChange={e => { const value = e.target.value; if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(value) && value >= '2025-01' && value <= '2030-12') setMonth(value); }}/><button aria-label="下一个研究月" onClick={() => moveMonth(1)} disabled={month >= '2030-12'}><ChevronRight size={20}/></button><button onClick={() => setMonth(today.slice(0, 7))}>本月</button></div></header>
      <h3 className="corporate-month-title">{monthly.title}</h3><p className="corporate-month-summary">{monthly.summary}</p>
    </section>

    <div className="corporate-toolbar"><label className="corporate-search"><Search size={19}/><input aria-label="搜索关键公司" placeholder="搜索公司、代码或观察指标" value={search} onChange={e => setSearch(e.target.value)}/></label><label><span>研究分组</span><select aria-label="公司研究分组" value={group} onChange={e => setGroup(e.target.value)}><option value="all">全部分组</option>{groups.map(item => <option key={item}>{item}</option>)}</select></label><label><span>下一财报排期</span><select aria-label="公司排期状态" value={coverage} onChange={e => setCoverage(e.target.value)}><option value="all">全部公司</option><option value="confirmed">有已核实财报</option><option value="pending">财报排期待核验</option></select></label><span className="corporate-result-count">显示 {companies.length} / {CORPORATE_WATCHLIST.length} 家</span></div>

    <section className="corporate-confirmed-month"><div className="corporate-section-title"><h3>{month} · 已核实财报与经营节点</h3><span>当前月未来7天核心财报优先 · 默认8组 · 发布／电话会按组计一次</span></div>{visibleConfirmed.length ? <div className="corporate-next-grid">{displayedConfirmed.map(event => <article className="corporate-next-node" key={event.id}><span className="corporate-node-date">{isNextWeek(event) && <b className="corporate-week-badge">未来7天</b>}<CalendarDays size={17}/>{event.date} · {eventTime(event)}</span><button className="corporate-node-open" onClick={() => onOpenEvent(event)}><strong>{event.title}</strong><ArrowRight size={18}/></button><SignalStars ticker={event.symbols[0]}/><p>{event.corporate?.readThrough || getCompanyResearch(event.symbols[0]).readThrough}</p><div className="corporate-node-bottom"><span>{scopes[getCompanyResearch(event.symbols[0]).scope]}</span><a href={event.source.url} target="_blank" rel="noreferrer">官方排期 <ExternalLink size={14}/></a></div></article>)}</div> : <p className="corporate-empty">该月及当前筛选下尚未收录已核实财报／经营节点。研究计划不会自动转换为具体日期。</p>}{visibleConfirmed.length > 8 && <button className="corporate-show-all" onClick={() => setExpandedMonth(expandedMonth === month ? '' : month)}>{expandedMonth === month ? '收起为8组' : `展开本月全部 ${visibleConfirmed.length} 组`}<ChevronRight size={17}/></button>}</section>

    <section className="corporate-month-study" aria-label="月度财报研究">
      <h3>行业判断框架与验证条件</h3>
      <div className="corporate-industry-readings">{([['半导体与算力链', monthly.semiconductor, 'semi'], ['医药与医疗细分', monthly.healthcare, 'health']] as const).map(([title, analysis, theme]) => <article className={`corporate-industry-reading ${theme}`} key={theme}><h3>{title}</h3><dl><div><dt>关注什么</dt><dd>{analysis.focus}</dd></div><div><dt>何时支持判断</dt><dd>{analysis.confirm}</dd></div><div><dt>何时推翻／待验证</dt><dd>{analysis.invalidate}</dd></div></dl></article>)}</div>
      <div className="corporate-interpretation-note"><strong>传导分两层看</strong><p>市场传导衡量跨行业观察价值，行业传导衡量对所属产业链的参考价值。星级是编辑研究分档，未做历史效果校准，也不是涨跌概率、收益预测或实时指数权重。</p></div>
    </section>

    <section className="corporate-year-plan" aria-label="未来十二个月财报研究计划"><div className="corporate-section-title"><h3>未来 12 个月研究计划</h3><span>人工研究模板 · 未自动完成逐月重研 · 待核验清单不生成日历日期</span></div><div className="corporate-month-grid">{plan.map(item => { const count = grouped(item.confirmed.filter(event => !isRoutineCorporateActivity(event))).length; return <button key={item.month} className={item.month === month ? 'active' : ''} aria-pressed={item.month === month} onClick={() => setMonth(item.month)}><strong>{item.month.slice(0, 4)} · {Number(item.month.slice(5))} 月</strong><span><b>{count}</b> 已核实节点</span><small>{item.pending.length} 家排期待核验</small></button>; })}</div></section>

    <section className="corporate-pending-month"><div className="corporate-section-title"><h3>{month} · 待核验研究清单</h3><span>按财报节奏安排研究，不等于公司已公告日期</span></div>{pending.length ? <div className="corporate-pending-list">{pending.map(c => <a key={c.ticker} href={c.irUrl} target="_blank" rel="noreferrer"><strong>{c.ticker}</strong><span>{c.name}</span><small>核对官方 IR <ExternalLink size={12}/></small></a>)}</div> : <p className="corporate-empty">当前筛选下没有待核验研究项；这不代表该月没有其他重要财报。</p>}<details className="corporate-method-notes"><summary>本月覆盖与判断口径</summary>{monthly.notes.map(note => <p key={note}>{note}</p>)}</details></section>

    <section className="corporate-activities"><label><input type="checkbox" checked={showActivities} onChange={e => setShowActivities(e.target.checked)}/>显示一般公司活动（补充资料）</label><p>常规大会不自动升级为市场方向事件。只有可核实的新指引、重大订单或经营披露，才另行评估传导。</p>{showActivities && (activities.length ? <div className="corporate-activity-list">{activities.map(event => <button key={event.id} onClick={() => onOpenEvent(event)}><span>{event.date}</span><strong>{event.title}</strong><small>一般活动 · 低优先级</small><ArrowRight size={16}/></button>)}</div> : <p>该研究月没有已收录的一般活动。</p>)}</section>

    <section className="corporate-company-research"><div className="corporate-section-title"><h3>公司研究档案</h3><span>“下一财报”从今天 {today} 起查找；不以活动代替财报</span></div>{groups.filter(item => group === 'all' || item === group).map(item => {
      const visible = companies.filter(c => c.group === item); if (!visible.length) return null;
      return <section className="corporate-group" key={item}><h3>{item}<span>{visible.length} 家</span></h3><div className="corporate-company-grid">{visible.map(c => {
        const financial = nextFinancial.get(c.ticker); const revenue = upcoming.find(event => event.symbols.includes(c.ticker) && kindOf(event) === 'revenue'); const research = getCompanyResearch(c.ticker);
        return <article className="corporate-company-card" key={c.ticker}><header><div><strong>{c.ticker}</strong><h4>{c.name}</h4></div><a href={c.irUrl} target="_blank" rel="noreferrer">官方 IR <ExternalLink size={15}/></a></header><span className={`corporate-scope ${research.scope}`}>{scopes[research.scope]}</span><p className="corporate-role">{c.role}</p><SignalStars ticker={c.ticker}/>
          <div className={`corporate-date-box ${financial ? 'confirmed' : 'pending'}`}><span className="corporate-date-status">{financial ? '下一已核实财报节点' : '下一财报日期 · 本系统待核验'}</span>{financial ? <><b>{financial.date} <small>{eventTime(financial)}</small></b><button onClick={() => onOpenEvent(financial)}>{financial.title}<ArrowRight size={17}/></button><a href={financial.source.url} target="_blank" rel="noreferrer">核对原始排期 <ExternalLink size={13}/></a></> : <><p>尚未取得已核实财报排期，不以历史惯例补具体日期。</p>{revenue && <button onClick={() => onOpenEvent(revenue)}>另有经营数据：{revenue.date} · {revenue.title}<ArrowRight size={16}/></button>}</>}</div>
          <h5>哪些信息可向行业传导</h5><p className="corporate-read-through">{research.readThrough}</p><h5>关键观察指标</h5><ul>{c.focus.map(focus => <li key={focus}>{focus}</li>)}</ul><div className="corporate-limit"><strong>适用范围与失效条件</strong><p>{research.limits}</p></div><p className="corporate-reporting-months">研究节奏：{research.reportingMonths.length ? research.reportingMonths.map(value => `${value}月`).join('、') : '待补充'} · 非确定排期</p><button className="corporate-filter-link" onClick={() => onFilterTicker(c.ticker, month)}>在 {month} 月历核对 {c.ticker}<ArrowRight size={17}/></button></article>;
      })}</div></section>;
    })}{!companies.length && <p className="corporate-empty">没有符合筛选的公司，请调整搜索或排期状态。</p>}</section>
    <footer className="corporate-boundary"><strong>研究范围与数据边界</strong><p>这里按公司业务代表性、公开指引和潜在传导范围安排研究。半导体、医药内部存在细分差异；个别公司的财报不能单独确定整个行业下一周涨跌，需要对照同业披露、相对板块表现和市场既有预期。</p><p>官方日期、研究节奏和事后验证分别保存。股票温度与事件后归档响应请在<a href="http://127.0.0.1:3000" target="_blank" rel="noreferrer">本机融合工作台 <ExternalLink size={14}/></a>查看（仅此电脑，需已启动本地服务）。</p></footer>
  </div>;
}
