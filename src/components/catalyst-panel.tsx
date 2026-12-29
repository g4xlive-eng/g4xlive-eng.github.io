'use client';

import { useMemo, useState } from 'react';
import { CalendarDays, Database, ExternalLink, RefreshCw, Search } from 'lucide-react';
import { addCalendarDays } from '@/lib/calendar';
import {
  CATALYST_KIND_LABELS, catalystBeijingTime, countCatalystAlerts, isCatalystAlert, safeCatalystLink,
  type CatalystEvent, type useCatalystScanner,
} from '@/lib/catalyst-scanner';
import { buildEventUpdateIndex, resolveEventUpdate, type EventUpdateInfo } from '@/lib/event-updates';
import ImportanceStars from './importance-stars';
import NewCircleBadge from './new-circle-badge';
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

function dayDiffLabel(dateStr: string, todayStr: string, isUpcoming: boolean): string {
  const t0 = Date.parse(`${todayStr}T12:00:00Z`);
  const t1 = Date.parse(`${dateStr}T12:00:00Z`);
  if (!Number.isFinite(t0) || !Number.isFinite(t1)) return '';
  const diff = Math.round((t1 - t0) / 86_400_000);
  if (diff === 0) return isUpcoming ? '今日待发' : '今日刚出';
  if (diff > 0) return diff === 1 ? '明天' : `${diff}天后`;
  const past = Math.abs(diff);
  return past === 1 ? '昨天' : `${past}天前`;
}

function CatalystItem({ event, alert, today, isUpcoming, updateInfo, onOpen }: {
  event: CatalystEvent;
  alert: boolean;
  today: string;
  isUpcoming: boolean;
  updateInfo: EventUpdateInfo | null;
  onOpen: () => void;
}) {
  const beijing = catalystBeijingTime(event);
  const offsetTag = dayDiffLabel(event.date, today, isUpcoming);
  return <article className={`catalyst-item importance-${event.stars} ${isUpcoming ? 'is-upcoming' : 'is-occurred'} kind-${event.kind}${updateInfo ? ' is-updated' : ''}`}>
    <div className="catalyst-item-meta">
      <span className={`catalyst-phase-pill ${isUpcoming ? 'upcoming' : 'occurred'}`}>
        {isUpcoming ? '待发生' : '已发生'}{offsetTag ? ` · ${offsetTag}` : ''}
      </span>
      <span className="catalyst-item-type">{CATALYST_KIND_LABELS[event.kind]}</span>
      <time dateTime={event.date}>{event.date}{beijing ? ` ${event.time}` : ''} 美东</time>
      {beijing && <span className="catalyst-item-beijing">{beijing} 北京</span>}
      <ImportanceStars stars={event.stars} compact />
    </div>
    <div className="catalyst-item-title">
      <h3>{event.title}{updateInfo && <> <NewCircleBadge info={updateInfo} /></>}</h3>
      <span className={`catalyst-status${alert ? ' is-alert' : ''}`}>{event.status}</span>
    </div>
    <p>{event.summary}</p>
    <p className="catalyst-observe"><strong>跟踪要点</strong> {event.watch}</p>
    <footer className="catalyst-item-footer">
      <div className="catalyst-item-sources" aria-label="来源">
        {event.sources.map(source => <SourceLink key={source.url} {...source} />)}
      </div>
      <div className="catalyst-ticker-chips">
        {event.tickers.map(tk => <span key={tk} className="catalyst-ticker-chip">{tk}</span>)}
      </div>
      <button type="button" className="catalyst-calendar-link" onClick={onOpen} aria-label={`在日历查看${event.title}`}><CalendarDays size={15} aria-hidden="true" />在日历定位</button>
    </footer>
  </article>;
}

type Activity = 'recent' | 'alerts' | 'scheduled' | 'updated' | 'all';

export default function CatalystPanel({ scan, today, onOpenEvent, initialKind, initialKeyword }: {
  scan: ReturnType<typeof useCatalystScanner>;
  today: string;
  onOpenEvent: (event: CatalystEvent) => void;
  onOpenPushSettings?: () => void;
  initialKind?: string;
  initialKeyword?: string;
}) {
  const { snapshot, loading, refreshing, error, fallback, refresh } = scan;
  const validInitialKind = (initialKind && Object.hasOwn(CATALYST_KIND_LABELS, initialKind) ? initialKind : 'all') as 'all' | CatalystEvent['kind'];
  const [keyword, setKeyword] = useState(initialKeyword || '');
  const [kind, setKind] = useState<'all' | CatalystEvent['kind']>(validInitialKind);
  const [activity, setActivity] = useState<Activity>(validInitialKind === 'insider' || initialKeyword ? 'all' : 'recent');
  const [minimum, setMinimum] = useState('1');

  const { events, sources, changes } = snapshot;
  const updateIndex = useMemo(
    () => buildEventUpdateIndex({ catalystChanges: changes, today }),
    [changes, today]
  );
  const getUpdate = (ev: CatalystEvent) => resolveEventUpdate(ev, today, updateIndex);
  const updatedCount = useMemo(() => events.filter(e => Boolean(resolveEventUpdate(e, today, updateIndex))).length, [events, today, updateIndex]);
  const alertCount = countCatalystAlerts(events, today);
  const insiderCount = events.filter(e => e.kind === 'insider').length;
  const focusCounts = {
    ANT: events.filter(e => e.tickers.includes('ANT')).length,
    SPCX: events.filter(e => e.tickers.includes('SPCX')).length,
    TSLA: events.filter(e => e.tickers.includes('TSLA')).length,
  };
  const sourceErrors = sources.filter(source => source.status === 'error').length;
  const sourceUnchecked = sources.filter(source => source.status === 'never').length;
  const next14 = addCalendarDays(today, 14);
  const prior21 = addCalendarDays(today, -21);
  const query = keyword.trim().toLowerCase();

  const applyQuickPreset = (preset: { nextKind?: 'all' | CatalystEvent['kind']; nextKeyword?: string; nextActivity?: Activity }) => {
    if (preset.nextKind !== undefined) setKind(preset.nextKind);
    if (preset.nextKeyword !== undefined) setKeyword(preset.nextKeyword);
    if (preset.nextActivity !== undefined) setActivity(preset.nextActivity);
  };

  const matched = events.filter(event => {
    if (kind !== 'all' && event.kind !== kind) return false;
    if (event.stars < Number(minimum)) return false;
    if (activity === 'updated' && !getUpdate(event)) return false;
    if (activity === 'alerts' && !isCatalystAlert(event, today)) return false;
    if (activity === 'scheduled' && (event.state !== 'scheduled' || event.date < today || event.date > next14)) return false;
    if (activity === 'recent' && (event.date < prior21 || event.date > next14)) return false;
    return !query || [event.title, event.status, event.summary, ...event.tickers, event.thread].join(' ').toLowerCase().includes(query);
  });

  const isFutureScheduled = (ev: CatalystEvent) =>
    ev.date > today || (ev.date === today && ev.state === 'scheduled');

  // Zone 1: Upcoming / Not-yet-occurred events -> strictly sorted nearest date/time first (ascending)
  const upcomingEvents = matched
    .filter(isFutureScheduled)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || b.stars - a.stars);

  // Zone 2: Occurred / Already-published events -> strictly sorted newest date/time first (descending)
  const occurredEvents = matched
    .filter(ev => !isFutureScheduled(ev))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '') || b.stars - a.stars);

  const totalVisible = upcomingEvents.length + occurredEvents.length;
  const latestChanges = changes.slice(0, 8);
  const eventById = new Map(events.map(event => [event.id, event]));

  return <section className="catalyst-panel" aria-labelledby="catalyst-title">
    <header className="catalyst-heading">
      <div>
        <h2 id="catalyst-title">重要事件扫描与高管增持监测</h2>
        <p>实时追踪 ANT / SPCX / TSLA 等重点美股重大 SEC 披露、高管真金白银增持（仅 Code P 公开市场买入，已剔除一切减持）、国会听证与联邦监管规则。</p>
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" className="catalyst-scan-button" disabled={loading || refreshing} onClick={() => void refresh()}>
          <RefreshCw size={17} aria-hidden="true" className={refreshing ? 'is-scanning' : undefined} />
          {refreshing ? '扫描官方来源中…' : '立即刷新扫描'}
        </button>
      </div>
    </header>
    <div className="catalyst-activity" aria-label="扫描概况" aria-live="polite">
      <span><strong>{updatedCount}</strong> 项近期新更</span>
      <span><strong>{alertCount}</strong> 项重点预警</span>
      <span><strong>{insiderCount}</strong> 笔高管公开市场增持 (Code P)</span>
      <span>美东基准日 <strong>{today}</strong></span>
      <span>{fallback ? '存档核验' : '最近扫描'} <strong>{updateTime(snapshot.updatedAt)}</strong></span>
      <span>{sources.length ? `${sources.length - sourceErrors - sourceUnchecked}/${sources.length} 官方源在线` : '来源状态待更新'}</span>
    </div>
    <div className="catalyst-quick-pills" role="group" aria-label="快捷主题筛选">
      <button
        type="button"
        className={`catalyst-pill ${kind === 'all' && !keyword && activity === 'recent' ? 'active' : ''}`}
        onClick={() => applyQuickPreset({ nextKind: 'all', nextKeyword: '', nextActivity: 'recent' })}
      >
        近期重点窗口
      </button>
      <button
        type="button"
        className={`catalyst-pill ${activity === 'updated' ? 'active' : ''}`}
        onClick={() => applyQuickPreset({ nextKind: 'all', nextKeyword: '', nextActivity: activity === 'updated' ? 'recent' : 'updated' })}
      >
        <span className="ft-new-circle is-compact" aria-hidden="true">新</span> 近期新更条目 <b>{updatedCount}</b>
      </button>
      <button
        type="button"
        className={`catalyst-pill insider ${kind === 'insider' ? 'active' : ''}`}
        onClick={() => applyQuickPreset({ nextKind: 'insider', nextKeyword: '', nextActivity: 'all' })}
      >
        高管真金白银增持 · Code P <b>{insiderCount}</b>
      </button>
      {(['ANT', 'SPCX', 'TSLA'] as const).map(tk => (
        <button
          key={tk}
          type="button"
          className={`catalyst-pill focus ${keyword.toUpperCase() === tk ? 'active' : ''}`}
          onClick={() => applyQuickPreset({ nextKind: 'all', nextKeyword: keyword.toUpperCase() === tk ? '' : tk, nextActivity: 'all' })}
        >
          {tk} 专项监测 <b>{focusCounts[tk]}</b>
        </button>
      ))}
      <button
        type="button"
        className={`catalyst-pill ${kind === 'filing' && !keyword ? 'active' : ''}`}
        onClick={() => applyQuickPreset({ nextKind: 'filing', nextKeyword: '', nextActivity: 'all' })}
      >
        SEC 8-K / 13G 重大披露
      </button>
      <button
        type="button"
        className={`catalyst-pill ${kind === 'rule' && !keyword ? 'active' : ''}`}
        onClick={() => applyQuickPreset({ nextKind: 'rule', nextKeyword: '', nextActivity: 'all' })}
      >
        BIS / FAA / NHTSA 监管
      </button>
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
          <label className="catalyst-search"><Search size={17} aria-hidden="true" /><input aria-label="搜索催化事件" placeholder="搜索名称、高管姓名或股票代码 (如 ANT / SPCX / TSLA)" value={keyword} onChange={event => setKeyword(event.target.value)} /></label>
          <select aria-label="扫描事件类型" value={kind} onChange={event => setKind(event.target.value as typeof kind)}>
            <option value="all">全部类型</option>
            {Object.entries(CATALYST_KIND_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <select aria-label="扫描事件范围" value={activity} onChange={event => setActivity(event.target.value as Activity)}>
            <option value="recent">近 21 天至未来 14 天</option>
            <option value="updated">近期新更条目（带新标）</option>
            <option value="alerts">重点预警</option>
            <option value="scheduled">未来 14 天排期</option>
            <option value="all">全部收录记录 (近75天)</option>
          </select>
          <select aria-label="扫描事件最低星级" value={minimum} onChange={event => setMinimum(event.target.value)}>
            <option value="1">全部星级</option><option value="4">4 星以上</option><option value="5">仅 5 星</option>
          </select>
        </div>
        <p className="catalyst-count">
          共 <strong>{totalVisible}</strong> 项事件（待发生排期 <strong>{upcomingEvents.length}</strong> 项 · 已发生披露 <strong>{occurredEvents.length}</strong> 项）
        </p>
        {!totalVisible && !loading && <p className="catalyst-feedback">此范围暂无符合条件的已收录事件，可点击上方「全部收录记录」或重置筛选。</p>}

        {upcomingEvents.length > 0 && (
          <div className="catalyst-zone upcoming-zone">
            <div className="catalyst-zone-header">
              <span className="catalyst-zone-dot upcoming" />
              <strong>即将到来 · 待发生重点排期（{upcomingEvents.length} 项）</strong>
              <small>按距离美东今日 {today} 由近及远正序排列</small>
            </div>
            <div className="catalyst-events">
              {upcomingEvents.map(event => (
                <CatalystItem key={event.id} event={event} alert={isCatalystAlert(event, today)} today={today} isUpcoming={true} updateInfo={getUpdate(event)} onOpen={() => onOpenEvent(event)} />
              ))}
            </div>
          </div>
        )}

        {upcomingEvents.length > 0 && occurredEvents.length > 0 && (
          <div className="catalyst-timeline-divider" role="separator" aria-label="待发生事件与已发生事件分界线">
            <span className="divider-line" />
            <span className="divider-badge">
              美东今日基准线 {today} · 上方为待发生排期（正序） ／ 下方为已发生披露（按最新时间倒序）
            </span>
            <span className="divider-line" />
          </div>
        )}

        {occurredEvents.length > 0 && (
          <div className="catalyst-zone occurred-zone">
            <div className="catalyst-zone-header">
              <span className="catalyst-zone-dot occurred" />
              <strong>已发生 · 近期落地披露与监管进展（{occurredEvents.length} 项）</strong>
              <small>严格按发生日期与时间由新到旧倒序排列</small>
            </div>
            <div className="catalyst-events">
              {occurredEvents.map(event => (
                <CatalystItem key={event.id} event={event} alert={isCatalystAlert(event, today)} today={today} isUpcoming={false} updateInfo={getUpdate(event)} onOpen={() => onOpenEvent(event)} />
              ))}
            </div>
          </div>
        )}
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
