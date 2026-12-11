'use client';

import { useState } from 'react';
import { CalendarDays, Database, ExternalLink, RefreshCw, Search } from 'lucide-react';
import { addCalendarDays } from '@/lib/calendar';
import {
  CATALYST_KIND_LABELS, catalystBeijingTime, countCatalystAlerts, isCatalystAlert, safeCatalystLink,
  type CatalystEvent, type useCatalystScanner,
} from '@/lib/catalyst-scanner';
import ImportanceStars from './importance-stars';
import './catalyst-panel.css';

const changeLabels = { added: '新增', updated: '进展', rescheduled: '改期', cancelled: '取消' };
const updatedFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function updateTime(value: string | null | undefined): string {
  if (!value) return '暂无记录';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? `${updatedFormatter.format(date)} 北京时间` : '时间未核验';
}

function SourceLink({ name, url }: { name: string; url: string }) {
  const href = safeCatalystLink(url);
  return href ? <a href={href} target="_blank" rel="noreferrer">{name}<ExternalLink size={14} aria-hidden="true" /></a> : <span>{name}</span>;
}

function CatalystItem({ event, alert, onOpen }: { event: CatalystEvent; alert: boolean; onOpen: () => void }) {
  const beijing = catalystBeijingTime(event);
  return <article className={`catalyst-item importance-${event.stars}`}>
    <div className="catalyst-item-meta">
      <span className="catalyst-item-type">{CATALYST_KIND_LABELS[event.kind]}</span>
      <time dateTime={event.date}>{event.date}{beijing ? ` ${event.time}` : ''} 美东</time>
      {beijing && <span className="catalyst-item-beijing">{beijing} 北京</span>}
      <ImportanceStars stars={event.stars} compact />
    </div>
    <div className="catalyst-item-title">
      <h3>{event.title}</h3>
      <span className={`catalyst-status${alert ? ' is-alert' : ''}`}>{event.status}</span>
    </div>
    <p>{event.summary}</p>
    <p className="catalyst-observe"><strong>继续观察</strong> {event.watch}</p>
    <footer className="catalyst-item-footer">
      <div className="catalyst-item-sources" aria-label="来源">
        {event.sources.map(source => <SourceLink key={source.url} {...source} />)}
      </div>
      <span className="catalyst-tickers">{event.tickers.join(' · ')}</span>
      <button type="button" className="catalyst-calendar-link" onClick={onOpen} aria-label={`在日历查看${event.title}`}><CalendarDays size={17} aria-hidden="true" />在日历查看</button>
    </footer>
  </article>;
}

type Activity = 'recent' | 'alerts' | 'scheduled' | 'all';

export default function CatalystPanel({ scan, today, onOpenEvent, onOpenPushSettings }: {
  scan: ReturnType<typeof useCatalystScanner>;
  today: string;
  onOpenEvent: (event: CatalystEvent) => void;
  onOpenPushSettings?: () => void;
}) {
  const { snapshot, loading, refreshing, error, fallback, refresh } = scan;
  const [keyword, setKeyword] = useState('');
  const [kind, setKind] = useState<'all' | CatalystEvent['kind']>('all');
  const [activity, setActivity] = useState<Activity>('recent');
  const [minimum, setMinimum] = useState('1');
  const { events, sources, changes } = snapshot;
  const alertCount = countCatalystAlerts(events, today);
  const sourceErrors = sources.filter(source => source.status === 'error').length;
  const sourceUnchecked = sources.filter(source => source.status === 'never').length;
  const next14 = addCalendarDays(today, 14);
  const prior14 = addCalendarDays(today, -14);
  const query = keyword.trim().toLowerCase();

  const visible = events.filter(event => {
    if (kind !== 'all' && event.kind !== kind) return false;
    if (event.stars < Number(minimum)) return false;
    if (activity === 'alerts' && !isCatalystAlert(event, today)) return false;
    if (activity === 'scheduled' && (event.state !== 'scheduled' || event.date < today || event.date > next14)) return false;
    if (activity === 'recent' && (event.date < prior14 || event.date > next14)) return false;
    return !query || [event.title, event.status, event.summary, ...event.tickers, event.thread].join(' ').toLowerCase().includes(query);
  }).sort((left, right) => {
    const rank = (event: CatalystEvent) => event.state === 'scheduled' && event.date >= today ? 0 : isCatalystAlert(event, today) ? 1 : 2;
    const leftRank = rank(left);
    return leftRank - rank(right) || (leftRank === 0
      ? left.date.localeCompare(right.date) || (left.time || '').localeCompare(right.time || '') || right.stars - left.stars
      : right.date.localeCompare(left.date) || right.stars - left.stars);
  });

  const latestChanges = changes.slice(0, 8);
  const eventById = new Map(events.map(event => [event.id, event]));

  return <section className="catalyst-panel" aria-labelledby="catalyst-title">
    <header className="catalyst-heading">
      <div>
        <h2 id="catalyst-title">事件扫描与预警</h2>
        <p>追踪美国国会听证、法案流程、BIS 芯片规则和重点企业 SEC 披露，点击事件可进入日历研读。</p>
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {onOpenPushSettings && (
          <button type="button" className="catalyst-scan-button" onClick={onOpenPushSettings}>
            Google Chat / 微信推送配置
          </button>
        )}
        <button type="button" className="catalyst-scan-button" disabled={loading || refreshing} onClick={() => void refresh()}>
          <RefreshCw size={17} aria-hidden="true" className={refreshing ? 'is-scanning' : undefined} />
          {refreshing ? '扫描官方来源中…' : '立即扫描'}
        </button>
      </div>
    </header>
    <div className="catalyst-activity" aria-label="扫描概况" aria-live="polite">
      <span><strong>{alertCount}</strong> 项重点预警</span>
      <span>美东日期 <strong>{today}</strong></span>
      <span>{fallback ? '存档核验' : '最近扫描'} <strong>{updateTime(snapshot.updatedAt)}</strong></span>
      <span>{sources.length ? `${sources.length - sourceErrors - sourceUnchecked}/${sources.length} 来源可用` : '来源状态待更新'}</span>
    </div>
    {loading && <p className="catalyst-feedback" role="status">正在读取最新扫描记录。</p>}
    {(error || sourceErrors > 0 || fallback) && <p className="catalyst-feedback catalyst-feedback-warning" role="status">
      {fallback ? '正在展示随站点发布的核验记录。' : ''}
      {error && ` ${error}。`}
      {sourceErrors > 0 && ` ${sourceErrors} 个来源扫描失败，继续显示已有核验记录。`}
    </p>}
    {!loading && sourceUnchecked > 0 && <p className="catalyst-feedback" role="status">{sourceUnchecked} 个来源尚未完成首次扫描。</p>}
    <div className="catalyst-workspace">
      <section className="catalyst-main" aria-label="事件追踪">
        <div className="catalyst-filter-bar">
          <label className="catalyst-search"><Search size={17} aria-hidden="true" /><input aria-label="搜索催化事件" placeholder="搜索名称、票号或代码" value={keyword} onChange={event => setKeyword(event.target.value)} /></label>
          <select aria-label="扫描事件类型" value={kind} onChange={event => setKind(event.target.value as typeof kind)}>
            <option value="all">全部类型</option>
            {Object.entries(CATALYST_KIND_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <select aria-label="扫描事件范围" value={activity} onChange={event => setActivity(event.target.value as Activity)}>
            <option value="recent">前后 14 天</option>
            <option value="alerts">重点预警</option>
            <option value="scheduled">未来 14 天排期</option>
            <option value="all">全部记录</option>
          </select>
          <select aria-label="扫描事件最低星级" value={minimum} onChange={event => setMinimum(event.target.value)}>
            <option value="1">全部星级</option><option value="4">4 星以上</option><option value="5">仅 5 星</option>
          </select>
        </div>
        <p className="catalyst-count">{visible.length} 项已收录事件</p>
        {!visible.length && !loading && <p className="catalyst-feedback">此范围暂无符合条件的已收录事件，可调整筛选或重新扫描。</p>}
        <div className="catalyst-events">
          {visible.map(event => <CatalystItem key={event.id} event={event} alert={isCatalystAlert(event, today)} onOpen={() => onOpenEvent(event)} />)}
        </div>
      </section>
      <aside className="catalyst-aside" aria-label="变化与扫描来源">
        <section>
          <h3>最近变化</h3>
          <p>重点预警涵盖未来 7 天的已排期事件和过去 14 天仍需跟踪的事项，均为 4 星及以上。</p>
          {latestChanges.length ? <ul className="catalyst-change-list">
            {latestChanges.map(change => {
              const event = eventById.get(change.eventId);
              const evidence = event?.sources[0];
              return <li key={change.id}>
                <div className="catalyst-change-meta"><b>{changeLabels[change.kind]}</b><time dateTime={change.at}>{updateTime(change.at)}</time></div>
                <strong>{change.title}</strong>
                {change.oldDate && change.newDate && change.oldDate !== change.newDate && <span>由 {change.oldDate} 改为 {change.newDate}（美东）</span>}
                {evidence && <SourceLink {...evidence} />}
              </li>;
            })}
          </ul> : <p className="catalyst-side-empty">尚无已记录的扫描变化。</p>}
        </section>
        <section>
          <h3><Database size={18} aria-hidden="true" /> 扫描来源</h3>
          <ul className="catalyst-source-list">
            {sources.map(source => <li key={source.id}>
              <header><SourceLink {...source} /><b>{source.status === 'ok' ? '可用' : source.status === 'error' ? '扫描失败' : '待扫描'}</b></header>
              <span>上次成功 {updateTime(source.lastSuccessAt)}</span>
              {source.status === 'error' && <><span>最近尝试 {updateTime(source.lastAttemptAt)}</span>{source.error && <small>{source.error}</small>}</>}
            </li>)}
          </ul>
          {sources.length === 0 && <p className="catalyst-side-empty">当前没有可显示的来源状态。每条事件附原始证据。</p>}
          <p>扫描结果取决于已接入的官方来源和监测范围。星级用于安排研究优先级。</p>
        </section>
      </aside>
    </div>
  </section>;
}
