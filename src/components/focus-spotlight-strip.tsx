'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CalendarDays, Flame, Sparkles, Thermometer, TrendingUp } from 'lucide-react';
import type { CatalystEvent } from '@/lib/catalyst-scanner';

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
    label: 'Anthropic · 前沿 AI 大模型',
    theme: 'Claude 企业级 ARR · IPO 治理与董事增持',
    asOf: '—',
    price: null,
    dayReturn: null,
    weekReturn: null,
    relativeWeek: null,
    temperature: null,
    previousTemperature: null,
    stage: '加载中',
    direction: 'flat',
  },
  {
    ticker: 'SPCX',
    name: 'SpaceX',
    label: 'SpaceX · 商业航天与算力基建',
    theme: 'Starship/Starlink · 513 亿美元 GPU 算力租赁',
    asOf: '—',
    price: null,
    dayReturn: null,
    weekReturn: null,
    relativeWeek: null,
    temperature: null,
    previousTemperature: null,
    stage: '加载中',
    direction: 'flat',
  },
  {
    ticker: 'TSLA',
    name: '特斯拉',
    label: '特斯拉 · 智驾 Robotaxi 与储能',
    theme: 'FMVSS 智驾监管 · 独立战略与交付毛利',
    asOf: '—',
    price: null,
    dayReturn: null,
    weekReturn: null,
    relativeWeek: null,
    temperature: null,
    previousTemperature: null,
    stage: '加载中',
    direction: 'flat',
  },
];

function fmtPct(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '—';
  return `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`;
}

export default function FocusSpotlightStrip({
  catalystEvents,
  activeSearch,
  onFilterCalendarTicker,
  onOpenTemperature,
  onOpenCatalystFilter,
  onOpenEvent,
}: {
  catalystEvents: CatalystEvent[];
  activeSearch: string;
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
        // Keep clean fallback cards populated from live catalystEvents.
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
    <section className="focus-spotlight" aria-label="核心标的专项监测与高管增持雷达">
      <header className="focus-spotlight-head">
        <div className="focus-spotlight-title">
          <span className="focus-spotlight-kicker">
            <Sparkles size={15} />重点标的实时盯盘
          </span>
          <strong>ANT · SPCX · TSLA 重大事件与温度联动</strong>
          <small>聚合 SEC 8-K / 13D-13G、FAA/NHTSA 监管进展与常规盘五因子温度</small>
        </div>
        <div className="focus-spotlight-actions">
          <button
            type="button"
            className="focus-insider-pill"
            onClick={() => onOpenCatalystFilter({ kind: 'insider', keyword: '' })}
            title="仅监控 SEC Form 4 Code P 公开市场真金白银现金增持，已完全剔除一切高管减持与期权行权噪音"
          >
            <TrendingUp size={15} />
            <span>高管公开市场增持</span>
            <b>{insiderBuys.length} 条 Code P</b>
            <small>已剔除减持</small>
          </button>
          {activeSearch && ['ANT', 'SPCX', 'TSLA'].includes(activeSearch.toUpperCase()) && (
            <button
              type="button"
              className="focus-clear-pill"
              onClick={() => onFilterCalendarTicker('')}
            >
              显示全部日历事件
            </button>
          )}
        </div>
      </header>

      <div className="focus-spotlight-grid">
        {items.map(item => {
          const tickerEvents = eventsByTicker.get(item.ticker) || [];
          const latest = tickerEvents[0];
          const insiderForTicker = tickerEvents.find(e => e.kind === 'insider');
          const isFiltered = activeSearch.trim().toUpperCase() === item.ticker;
          const temp = item.temperature;
          const isCold = temp !== null && temp <= 30;
          const isHot = temp !== null && temp >= 78;

          return (
            <article
              key={item.ticker}
              className={`focus-card ${isFiltered ? 'is-active' : ''}`}
            >
              <div className="focus-card-top">
                <div className="focus-card-identity">
                  <span className="focus-ticker-chip">{item.ticker}</span>
                  <div>
                    <h3>{item.name}</h3>
                    <small>{item.theme}</small>
                  </div>
                </div>
                <div className="focus-quote-block">
                  <strong className="focus-price">
                    {item.price != null ? `$${item.price.toFixed(2)}` : '—'}
                  </strong>
                  <span
                    className={`focus-return ${
                      (item.dayReturn ?? 0) > 0 ? 'pos' : (item.dayReturn ?? 0) < 0 ? 'neg' : ''
                    }`}
                  >
                    单日 {fmtPct(item.dayReturn)} · 5日 {fmtPct(item.weekReturn)}
                  </span>
                </div>
              </div>

              <div className="focus-temp-bar-row">
                <span className="focus-temp-label">
                  <Thermometer size={14} />常规盘温度
                </span>
                <div className="focus-temp-track" aria-hidden="true">
                  <i
                    style={{ width: `${Math.max(6, Math.min(100, temp ?? 0))}%` }}
                    data-cold={isCold}
                    data-hot={isHot}
                  />
                </div>
                <span
                  className="focus-temp-badge"
                  data-cold={isCold}
                  data-hot={isHot}
                >
                  {temp != null ? `${temp}分 · ${item.stage}` : '待同步'}
                </span>
              </div>

              {insiderForTicker && (
                <button
                  type="button"
                  className="focus-insider-highlight"
                  onClick={() => onOpenEvent(insiderForTicker)}
                >
                  <Flame size={14} />
                  <span>{insiderForTicker.date.slice(5)} · {insiderForTicker.title.replace(`${item.ticker} `, '')}</span>
                  <ArrowUpRight size={14} />
                </button>
              )}

              {latest ? (
                <button
                  type="button"
                  className="focus-latest-catalyst"
                  onClick={() => onOpenEvent(latest)}
                >
                  <time>{latest.date.slice(5)}</time>
                  <span>{latest.title.replace(new RegExp(`^${item.ticker}\\s*(?:\\([^)]+\\))?\\s*`), '')}</span>
                  <ArrowUpRight size={14} />
                </button>
              ) : (
                <div className="focus-latest-empty">暂无近 60 天异常 SEC / 监管催化记录</div>
              )}

              <footer className="focus-card-foot">
                <button
                  type="button"
                  className={`focus-action-btn ${isFiltered ? 'active' : ''}`}
                  onClick={() => onFilterCalendarTicker(isFiltered ? '' : item.ticker)}
                >
                  <CalendarDays size={14} />
                  {isFiltered ? '已筛日历 · 点击取消' : `日历筛选 (${tickerEvents.length})`}
                </button>
                <button
                  type="button"
                  className="focus-action-btn"
                  onClick={() => onOpenTemperature(item.ticker)}
                >
                  <Thermometer size={14} />温度与分项
                </button>
                <button
                  type="button"
                  className="focus-action-btn"
                  onClick={() => onOpenCatalystFilter({ kind: 'all', keyword: item.ticker })}
                >
                  全部动态 ({tickerEvents.length})
                </button>
              </footer>
            </article>
          );
        })}
      </div>
    </section>
  );
}
