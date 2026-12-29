'use client';

import { useEffect, useRef, useState } from 'react';
import type { EventStage } from '@/types';
import { addCalendarDays, addTradingDays, inspectEventTime } from './calendar';
import type { ImportanceStars } from './event-priority';
import type { SyncedCalendarEvent } from './official-sync';

export const CATALYST_KIND_LABELS = {
  insider: '高管增持',
  filing: 'SEC 披露',
  hearing: '国会听证',
  bill: '法案进展',
  rule: '监管规则',
} as const;

export const FOCUS_WATCH_TICKERS = ['ANT', 'SPCX', 'TSLA'] as const;

export interface CatalystEvidence { name: string; url: string }

export interface CatalystEvent {
  id: string;
  kind: keyof typeof CATALYST_KIND_LABELS;
  title: string;
  date: string;
  time?: string;
  status: string;
  stars: ImportanceStars;
  tickers: string[];
  summary: string;
  watch: string;
  sources: CatalystEvidence[];
  state: 'scheduled' | 'watch' | 'resolved' | 'published' | 'cancelled';
  thread?: string;
  followUp?: boolean;
  verifiedAt?: string;
  previousDate?: string;
  updatedAt?: string;
  changeKind?: 'added' | 'updated' | 'rescheduled' | 'cancelled';
}

interface CatalystSource extends CatalystEvidence {
  id: string;
  status: 'ok' | 'error' | 'never';
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  error?: string;
  count?: number;
}

export interface CatalystChange {
  id: string;
  eventId: string;
  kind: 'added' | 'updated' | 'rescheduled' | 'cancelled';
  title: string;
  at: string;
  oldDate?: string;
  newDate?: string;
}

export interface CatalystSnapshot {
  events: CatalystEvent[];
  sources: CatalystSource[];
  changes: CatalystChange[];
  updatedAt: string | null;
  durable: boolean;
}

const emptySnapshot: CatalystSnapshot = { events: [], sources: [], changes: [], updatedAt: null, durable: false };

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const instant = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === value;
}

export function isCatalystAlert(event: CatalystEvent, today: string): boolean {
  if (event.stars < 4) return false;
  if (event.kind === 'insider') {
    return event.date <= today && event.date >= addCalendarDays(today, -30);
  }
  const hasFocus = event.tickers.some(t => (FOCUS_WATCH_TICKERS as readonly string[]).includes(t));
  const lookbackDays = hasFocus ? -21 : -14;
  return (
    (event.state === 'scheduled' && event.date >= today && event.date <= addCalendarDays(today, 7)) ||
    ((event.state === 'watch' || (event.state === 'published' && event.followUp === true)) &&
      event.date <= today && event.date >= addCalendarDays(today, lookbackDays))
  );
}

export function countCatalystAlerts(events: CatalystEvent[], today: string): number {
  return events.filter(event => isCatalystAlert(event, today)).length;
}

/** A reported date remains usable when the publisher did not specify the minute. */
function confirmedTime(event: CatalystEvent): string | undefined {
  if (!event.time) return undefined;
  try { return inspectEventTime(event.date, event.time).ambiguous ? undefined : event.time; }
  catch { return undefined; }
}

export function toCatalystCalendarEvent(event: CatalystEvent): SyncedCalendarEvent {
  const { id, title, date, tickers, stars, sources, state, summary, watch } = event;
  const stage = (start: string, end: string, title: string, description: string, checks: string[]): EventStage =>
    ({ start, end, title, description, checks });
  return {
    id, title, date, time: confirmedTime(event), symbols: tickers, certainty: 'official',
    category: (event.kind === 'filing' || event.kind === 'insider') ? 'corporate' : 'macro',
    impact: stars >= 4 ? 'high' : stars >= 3 ? 'medium' : 'low', importance: stars,
    ruleId: `catalyst-${event.kind}`,
    source: { name: sources[0]?.name || '近期催化扫描', url: sources[0]?.url || '', verifiedAt: event.verifiedAt?.slice(0, 10) || '' },
    description: `${event.status}。${summary}`,
    subtitle: event.status,
    previousDate: event.previousDate,
    ...(event.updatedAt ? { updatedAt: event.updatedAt } : {}),
    ...(event.changeKind ? { changeKind: event.changeKind } : {}),
    scheduleStatus: state === 'cancelled' ? 'cancelled' : state === 'scheduled' ? 'scheduled' : undefined,
    stages: {
      before: stage(addTradingDays(date, -2), addTradingDays(date, -1), '事件前核验',
        '核对原始公告、披露或议程，并确认后续窗口。', ['核对官方来源与最新时间']),
      during: stage(date, date, '读取当日原始文件', summary, ['记录公开可核验的变化']),
      after: stage(addTradingDays(date, 1), addTradingDays(date, 3), '追踪后续证据', watch, ['核对后续披露或官方程序进展']),
    },
  };
}

export function catalystBeijingTime(event: CatalystEvent): string | undefined {
  const time = confirmedTime(event);
  if (!time) return undefined;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(inspectEventTime(event.date, time).instant).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

export function safeCatalystLink(value: string): string | undefined {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : undefined; }
  catch { return undefined; }
}

function readEvents(value: unknown): CatalystEvent[] {
  if (!Array.isArray(value)) throw new Error('扫描响应缺少事件数据');
  if (value.some(event => !event || typeof event.id !== 'string' || !Object.hasOwn(CATALYST_KIND_LABELS, event.kind) ||
    !isDate(event.date) || !Number.isInteger(event.stars) || event.stars < 1 || event.stars > 5 ||
    typeof event.title !== 'string' || typeof event.status !== 'string' || typeof event.summary !== 'string' || typeof event.watch !== 'string' ||
    !Array.isArray(event.tickers) || !Array.isArray(event.sources) || !event.sources.length ||
    event.sources.some((source: unknown) => !source || typeof source !== 'object' || !('name' in source) ||
      typeof source.name !== 'string' || !('url' in source) || typeof source.url !== 'string' || !safeCatalystLink(source.url)) ||
    !['scheduled', 'watch', 'resolved', 'published', 'cancelled'].includes(event.state))) {
    throw new Error('扫描响应包含无效事件');
  }
  return value as CatalystEvent[];
}

async function requestJson(path: string, signal: AbortSignal, method = 'GET') {
  const response = await fetch(path, { method, cache: 'no-store', signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`${method === 'POST' ? '扫描' : '读取'}失败（HTTP ${response.status}）`);
  return response.json();
}

const IS_STATIC_CATALYSTS = process.env.NEXT_PUBLIC_STATIC_HOST === 'true';

async function loadSnapshot(signal: AbortSignal, scan: boolean): Promise<CatalystSnapshot> {
  let raw;
  if (IS_STATIC_CATALYSTS) {
    raw = await requestJson(`/api-static/catalysts.json?t=${Date.now()}`, signal, 'GET');
  } else {
    try {
      raw = await requestJson(scan ? '/api/catalysts/refresh' : '/api/catalysts', signal, scan ? 'POST' : 'GET');
    } catch (err) {
      raw = await requestJson(`/api-static/catalysts.json?t=${Date.now()}`, signal, 'GET').catch(() => { throw err; });
    }
  }
  if (!Array.isArray(raw?.sources) || !Array.isArray(raw?.changes)) throw new Error('扫描响应格式异常');
  return { ...raw, events: readEvents(raw.events) };
}

export function useCatalystScanner() {
  const [snapshot, setSnapshot] = useState(emptySnapshot);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [fallback, setFallback] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      try {
        const result = await loadSnapshot(AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]), false);
        if (!controller.signal.aborted && !pending.current) {
          setSnapshot(result);
          loaded.current = true;
          setError('');
          setFallback(false);
        }
      } catch (failure) {
        if (controller.signal.aborted) return;
        setError(failure instanceof Error ? failure.message : '官方扫描快照暂时无法读取');
        if (loaded.current) return;
        try {
          const baseline = await requestJson('/research/catalyst-baseline.json', AbortSignal.any([controller.signal, AbortSignal.timeout(7000)]));
          const events = readEvents(baseline?.events);
          if (controller.signal.aborted) return;
          setSnapshot({ ...emptySnapshot, events, updatedAt: baseline.verifiedAt || null });
          loaded.current = true;
          setFallback(true);
        } catch {
          // The API failure above remains visible even when the bundled baseline is unavailable.
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void run();
    const timer = window.setInterval(() => {
      if (!pending.current && document.visibilityState === 'visible') void run();
    }, 15 * 60_000);
    return () => { window.clearInterval(timer); controller.abort(); pending.current?.abort(); pending.current = null; };
  }, []);

  async function refresh() {
    if (pending.current || loading) return;
    const controller = new AbortController();
    pending.current = controller;
    setRefreshing(true);
    setError('');
    try {
      const result = await loadSnapshot(AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]), true);
      if (controller.signal.aborted) return;
      setSnapshot(result);
      loaded.current = true;
      setFallback(false);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : '扫描暂时不可用');
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setRefreshing(false);
      }
    }
  }

  return { snapshot, loading, refreshing, error, fallback, refresh };
}
