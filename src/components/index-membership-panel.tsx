'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, CalendarDays, CheckCircle2, ExternalLink, Search } from 'lucide-react';
import type { CalendarEvent } from '../types';
import { INDEX_MEMBERSHIP_CHANGES, INDEX_MEMBERSHIP_VERIFIED_AT, generateIndexMembershipEvents } from '../lib/index-membership';
import './index-membership.css';

type Props = { today?: string; onOpenEvent?: (event: CalendarEvent) => void };
type Member = { ticker: string; name: string };
function todayET() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function Members({ items, action }: { items: Member[]; action: 'addition' | 'deletion' }) {
  return <div className={`im-member-column ${action}`}><h4>{action === 'addition' ? '＋ 纳入公司' : '－ 剔除公司'} <small>{items.length} 家</small></h4>{items.length ? <ul className="im-members">{items.map(item => <li key={item.ticker}><strong>{item.ticker}</strong><span>{item.name}</span></li>)}</ul> : <p className="im-no-members">本条公告未列{action === 'addition' ? '纳入' : '剔除'}公司</p>}</div>;
}

export default function IndexMembershipPanel({ today = todayET(), onOpenEvent }: Props) {
  const [index, setIndex] = useState('all');
  const [action, setAction] = useState('all');
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const rows = useMemo(() => INDEX_MEMBERSHIP_CHANGES.filter(change => {
    const members = action === 'addition' ? change.additions : action === 'deletion' ? change.deletions : [...change.additions, ...change.deletions];
    return (index === 'all' || change.index === index) && (action === 'all' || members.length > 0) && (!query || members.some(member => `${member.ticker} ${member.name}`.toLowerCase().includes(query)));
  }).sort((a, b) => {
    const aFuture = a.effectiveDate >= today, bFuture = b.effectiveDate >= today;
    if (aFuture !== bFuture) return Number(bFuture) - Number(aFuture);
    return aFuture ? a.effectiveDate.localeCompare(b.effectiveDate) || b.announcementDate.localeCompare(a.announcementDate) : b.effectiveDate.localeCompare(a.effectiveDate) || b.announcementDate.localeCompare(a.announcementDate);
  }), [index, action, query, today]);
  const events = useMemo(() => {
    const years = [...new Set(INDEX_MEMBERSHIP_CHANGES.flatMap(change => [Number(change.announcementDate.slice(0, 4)), Number(change.effectiveDate.slice(0, 4))]))];
    return years.flatMap(generateIndexMembershipEvents);
  }, []);
  const open = (id: string, node: 'announcement' | 'effective') => { const event = events.find(item => item.indexChange?.changeId === id && item.indexChange.node === node); if (event) onOpenEvent?.(event); };
  const hasNode = (id: string, node: 'announcement' | 'effective') => Boolean(onOpenEvent && events.some(item => item.indexChange?.changeId === id && item.indexChange.node === node));
  const upcoming = INDEX_MEMBERSHIP_CHANGES.filter(change => change.effectiveDate >= today);

  return <section className="index-membership-panel" aria-labelledby="index-membership-title">
    <header className="im-heading"><div><h2 id="index-membership-title">指数公司纳入与剔除</h2><p>直接看谁加入、谁退出，以及公告何时发布、名单何时生效。</p></div><div className="im-verification"><CheckCircle2 size={18}/><span>官方公告核验<strong>{INDEX_MEMBERSHIP_VERIFIED_AT}</strong></span></div></header>
    <div className="im-scope-note"><strong>S&amp;P 500 与 Nasdaq-100 分开跟踪</strong><p>纳斯达克综合指数（IXIC）与纳指100（NDX）采用不同成员口径。定期调权不等于更换公司；下方规则窗口也不代表已经公布本轮名单。</p></div>
    <div className="im-summary"><span><b>{INDEX_MEMBERSHIP_CHANGES.length}</b> 条已核实变更记录</span><span><b>{upcoming.length}</b> 条待生效／当日核对</span><p>按已公告名单展示。当前快照不是实时全量成分库，后续修订仍须核对官方原文。</p></div>
    <div className="im-filters"><label className="im-search"><Search size={18}/><input aria-label="搜索指数增删公司" value={search} onChange={event => setSearch(event.target.value)} placeholder="搜索公司名称或代码，如 OKTA、MRNA"/></label><label><span>指数</span><select aria-label="指数增删范围" value={index} onChange={event => setIndex(event.target.value)}><option value="all">全部指数</option><option value="sp500">标普500 · S&amp;P 500</option><option value="nasdaq100">纳指100 · Nasdaq-100</option></select></label><label><span>变更类型</span><select aria-label="指数变更类型" value={action} onChange={event => setAction(event.target.value)}><option value="all">纳入与剔除</option><option value="addition">含纳入公司</option><option value="deletion">含剔除公司</option></select></label><span className="im-result-count">{rows.length} 条匹配</span></div>
    <div className="im-changes">{rows.map(change => {
      const pending = change.effectiveDate > today, sameDay = change.effectiveDate === today;
      const timing = change.effectiveSession === 'before-open' ? '开盘前生效' : change.effectiveSession === 'after-close' ? '收盘后生效' : '生效时刻待核验';
      return <article key={change.id} className={`im-change ${pending ? 'is-pending' : sameDay ? 'is-today' : 'is-complete'}`}><header><h3>{change.indexName}</h3><span className={`im-status ${pending ? 'pending' : sameDay ? 'today' : 'complete'}`}>{pending ? '已公告 · 待生效' : sameDay ? '今日生效 · 核对时刻' : '生效日已过 · 历史公告'}</span></header>
        <div className="im-date-flow"><div><span>公告日</span><strong>{change.announcementDate}</strong><small>{change.announcementTime ? `${change.announcementTime} ET` : '公告分钟未单独核实'}</small></div><ArrowRight size={18}/><div><span>生效日 · 美东</span><strong>{change.effectiveDate}</strong><small>{timing}{change.effectiveTime ? ` · ${change.effectiveTime} ET` : ''}</small></div></div>
        <div className="im-member-grid"><Members items={change.additions} action="addition"/><Members items={change.deletions} action="deletion"/></div>
        <div className="im-reason"><h4>变更原因与口径</h4><p>{change.reason}</p>{change.notes.length > 0 && <ul>{change.notes.map(note => <li key={note}>{note}</li>)}</ul>}</div>
        <footer><div className="im-calendar-actions"><button disabled={!hasNode(change.id, 'announcement')} onClick={() => open(change.id, 'announcement')}><CalendarDays size={16}/>公告日历</button><button disabled={!hasNode(change.id, 'effective')} onClick={() => open(change.id, 'effective')}><CalendarDays size={16}/>生效日历</button></div><a href={change.source.url} target="_blank" rel="noreferrer">官方公告<ExternalLink size={15}/></a></footer>
      </article>;
    })}</div>
    {!rows.length && <p className="im-empty">未找到匹配的已收录记录。没有结果不代表公司未来不会加入或剔除，请调整筛选并核对指数商公告。</p>}
    <div className="im-boundary"><strong>待公告名单与研究边界</strong><p>纳指100的12月年度名单如尚未在本快照中核实，会保持待核验；标普500临时增删可在季度窗口以外另行公告。不会依据市值排名或规则窗口生成未经确认的公司名单。</p><p>纳入／剔除表示指数成员身份变化，不表示公司质量、涨跌方向或被动资金已经执行。观察窗口与实际名单公告分别保留。</p></div>
  </section>;
}
