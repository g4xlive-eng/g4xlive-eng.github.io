'use client';

import { CalendarDays, ExternalLink } from 'lucide-react';
import type { CalendarEvent } from '../types';
import { INDEX_MEMBERSHIP_CHANGES } from '../lib/index-membership';
import './index-membership.css';

export default function IndexMembershipEvidence({ event }: { event: CalendarEvent }) {
  const info = event.indexChange;
  if (!info) return null;
  const record = INDEX_MEMBERSHIP_CHANGES.find(change => change.id === info.changeId);
  const timing = record?.effectiveSession === 'before-open' ? '开盘前生效' : record?.effectiveSession === 'after-close' ? '收盘后生效' : '生效时刻待核验';
  return <section className="index-membership-evidence" aria-label="指数公司增删名单证据">
    <header><span>已公告名单 · {info.node === 'announcement' ? '公告节点' : '生效节点'}</span><h3>{info.indexName}</h3></header>
    <div className="im-evidence-dates"><p><CalendarDays size={16}/><span>公告日<strong>{info.announcementDate}{record?.announcementTime ? ` ${record.announcementTime} ET` : ''}</strong></span></p><p><CalendarDays size={16}/><span>生效日<strong>{info.effectiveDate} · {timing}</strong></span></p></div>
    <div className="im-member-grid">{([{ key: 'addition', title: '＋ 纳入公司', members: info.additions }, { key: 'deletion', title: '－ 剔除公司', members: info.deletions }] as const).map(group => <div className={`im-member-column ${group.key}`} key={group.key}><h4>{group.title} <small>{group.members.length} 家</small></h4>{group.members.length ? <ul className="im-members">{group.members.map(member => <li key={member.ticker}><strong>{member.ticker}</strong><span>{member.name}</span></li>)}</ul> : <p className="im-no-members">本条未列此类公司</p>}</div>)}</div>
    <div className="im-evidence-reason"><h4>官方变更说明</h4><p>{info.reason}</p>{info.notes.length > 0 && <ul>{info.notes.map(note => <li key={note}>{note}</li>)}</ul>}</div>
    <p className="im-evidence-boundary">这是{info.index === 'sp500' ? '标普500' : '纳指100'}的成员变更，不能套用到{info.index === 'sp500' ? '标普400／600' : '纳斯达克综合指数'}。公告前的名单不回填为已知信号；纳入或剔除不自动代表买卖方向、资金已经执行或收益概率。</p>
    <a className="im-evidence-source" href={event.source.url} target="_blank" rel="noreferrer">核对指数商官方原文<ExternalLink size={14}/></a>
  </section>;
}
