'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Thermometer, TrendingUp } from 'lucide-react';
import type { CatalystEvent } from '@/lib/catalyst-scanner';
import { resolveEventUpdate, type EventUpdateInfo } from '@/lib/event-updates';
import NewCircleBadge from './new-circle-badge';

interface FocusWatchItem {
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
}

const FOCUS_DEFAULTS: FocusWatchItem[] = [
  {
    ticker: 'ANT',
    name: 'Anthropic',
    label: 'Anthropic',
    theme: '前沿 AI',
    asOf: '—',
    price: null,
    dayReturn: null,
    weekReturn: null,
    relativeWeek: null,
    temperature: null,
    previousTemperature: null,
    stage: '—',
    direction: 'flat',
  },
  {
    ticker: 'SPCX',
    name: 'SpaceX',
    label: 'SpaceX',
    theme: '航天算力',
    asOf: '—',
    price: null,
    dayReturn: null,
    weekReturn: null,
    relativeWeek: null,
    temperature: null,
    previousTemperature: null,
    stage: '—',
    direction: 'flat',
  },
  {
    ticker: 'TSLA',
    name: '特斯拉',
    label: '特斯拉',
    theme: '智驾储能',
    asOf: '—',
    price: null,
    dayReturn: null,
    weekReturn: null,
    relativeWeek: null,
    temperature: null,
    previousTemperature: null,
    stage: '—',
    direction: 'flat',
  },
];

function fmtPct(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '—';
  return `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`;
}

function cleanHeadline(title: string, ticker: string): string {
  return title
    .replace(new RegExp(`^${ticker}\\s*(?:\\([^)]+\\))?\\s*(?:8-K\\s*·\\s*)?`, 'i'), '')
    .replace(/^高管真金白银增持\s*·\s*/, '高管增持: ')
    .trim();
}

export default function FocusSpotlightStrip({
  catalystEvents,
  activeSearch,
  today = '',
  updateIndex,
  onFilterCalendarTicker,
  onOpenTemperature,
  onOpenCatalystFilter,
  onOpenEvent,
}: {
  catalystEvents: CatalystEvent[];
  activeSearch: string;
  today?: string;
  updateIndex?: Map<string, EventUpdateInfo>;
  onFilterCalendarTicker: (ticker: string) => void;
  onOpenTemperature: (ticker: string) => void;
  onOpenCatalystFilter: (filter: { kind?: CatalystEvent['kind'] | 'all'; keyword?: string }) => void;
  onOpenEvent: (event: CatalystEvent) => void;
}) {
  const [items, setItems] = useState<FocusWatchItem[]>(FOCUS_DEFAULTS);

  useEffect(() => {
    let cancelled = false;
    const isStatic = process.env.NEXT_PUBLIC_STATIC_HOST === 'true';
    const load = async () => {
      try {
        let res = await fetch(isStatic ? `/api-static/briefing.json?t=${Date.now()}` : '/api/briefing', {
          cache: 'no-store',
        });
        if (!isStatic && res.status === 404) {
          res = await fetch(`/api-static/briefing.json?t=${Date.now()}`, { cache: 'no-store' });
        }
        if (!res.ok) return;
        const data = await res.json();
        const list = data?.briefing?.focusWatchlist;
        if (!cancelled && Array.isArray(list) && list.length > 0) {
          setItems(list);
        }
      } catch {
        // Keep defaults
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const insiderBuys = useMemo(
    () => catalystEvents.filter(e => e.kind === 'insider').sort((a, b) => b.date.localeCompare(a.date)),
    [catalystEvents]
  );

  const freshInsiderUpdate = useMemo(
    () => (today ? insiderBuys.map(b => resolveEventUpdate(b, today, updateIndex)).find(Boolean) || null : null),
    [insiderBuys, today, updateIndex]
  );

  const eventsByTicker = useMemo(() => {
    const map = new Map<string, CatalystEvent[]>();
    for (const ticker of ['ANT', 'SPCX', 'TSLA']) {
      const matched = catalystEvents
        .filter(e => e.tickers.includes(ticker))
        .sort((a, b) => b.date.localeCompare(a.date) || b.stars - a.stars);
      map.set(ticker, matched);
    }
    return map;
  }, [catalystEvents]);

  return (
    <section className="ft-ribbon" aria-label="核心标的盯盘条">
      <div className="ft-ribbon-cards">
        {items.map(item => {
          const tickerEvents = eventsByTicker.get(item.ticker) || [];
          const insider = tickerEvents.find(e => e.kind === 'insider');
          const latest = insider || tickerEvents[0];
          const latestUpdate = latest && today ? resolveEventUpdate(latest, today, updateIndex) : null;
          const isFiltered = activeSearch.trim().toUpperCase() === item.ticker;
          const temp = item.temperature;
          const tempTone = temp == null ? 'neutral' : temp <= 30 ? 'cold' : temp >= 78 ? 'hot' : 'warm';

          return (
            <div key={item.ticker} className={`ft-watch-pill ${isFiltered ? 'is-active' : ''}`}>
              <button
                type="button"
                className="ft-watch-main"
                onClick={() => onFilterCalendarTicker(isFiltered ? '' : item.ticker)}
                title={isFiltered ? `取消日历 ${item.ticker} 筛选` : `点击在日历筛选 ${item.ticker} 全部 ${tickerEvents.length} 项事件`}
              >
                <span className="ft-ticker-badge">{item.ticker}</span>
                <span className="ft-company-name">{item.name}</span>
                <span className="ft-quote-num">
                  {item.price != null ? `$${item.price.toFixed(2)}` : '—'}
                </span>
                <span className={`ft-quote-chg ${(item.dayReturn ?? 0) > 0 ? 'up' : (item.dayReturn ?? 0) < 0 ? 'down' : ''}`}>
                  {fmtPct(item.dayReturn)}
                </span>
                <span className="ft-event-count">{tickerEvents.length}事件</span>
              </button>

              <button
                type="button"
                className={`ft-temp-tag tone-${tempTone}`}
                onClick={() => onOpenTemperature(item.ticker)}
                title={`查看 ${item.ticker} 常规盘五因子温度详情`}
              >
                <Thermometer size={13} />
                {temp != null ? `${temp}° ${item.stage}` : '温度'}
              </button>

              {latest && (
                <button
                  type="button"
                  className={`ft-latest-link ${latest.kind === 'insider' ? 'is-insider' : ''}`}
                  onClick={() => onOpenEvent(latest)}
                  title={latest.title}
                >
                  <time>{latest.date.slice(5)}</time>
                  <span>{cleanHeadline(latest.title, item.ticker)}</span>
                  {latestUpdate && <NewCircleBadge info={latestUpdate} compact />}
                  <ArrowUpRight size={13} />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          className="ft-insider-cta"
          onClick={() => onOpenCatalystFilter({ kind: 'insider', keyword: '' })}
          title="查看全部高管公开市场现金增持（仅 Form 4 Code P，已完全剔除减持）"
        >
          <TrendingUp size={15} />
          <div className="ft-insider-cta-text">
            <strong>
              高管增持雷达 · {insiderBuys.length} 笔
              {freshInsiderUpdate && <> <NewCircleBadge info={freshInsiderUpdate} compact /></>}
            </strong>
            <small>仅 Code P 现金买入 · 已剔除减持</small>
          </div>
          <ArrowUpRight size={14} />
        </button>
      </div>
    </section>
  );
}
