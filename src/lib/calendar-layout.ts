import type { CalendarEvent } from '../types';
import { addCalendarDays } from './calendar';

/** Sunday-first, date-only sheet; independent of the computer's timezone. */
export function visibleCalendarDays(month: string, selectedDate: string, week = false): string[] {
  const anchor = week ? selectedDate : `${month.slice(0, 7)}-01`;
  const first = new Date(`${anchor}T12:00:00Z`);
  const start = addCalendarDays(anchor, -first.getUTCDay());
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const count = week ? 7 : Math.ceil((first.getUTCDay() + lastDay) / 7) * 7;
  return Array.from({ length: count }, (_, index) => addCalendarDays(start, index));
}

export function eventsOnCalendarDay<T extends CalendarEvent & { scheduleStatus?: string }>(events: T[], date: string, showWindows: boolean): T[] {
  return events.filter(event => event.scheduleStatus !== 'cancelled' && (event.date === date || (showWindows && Object.values(event.stages).some(stage => stage.start <= date && date <= stage.end))));
}

export function compactEventTitle(title: string): string {
  return title.replace('美国非农就业报告', '非农就业报告').replace('美国 CPI 发布', 'CPI 通胀').replace('NYSE 提前收盘 / 流动性观察', '美股提前收盘').replace('PCE 通胀 / 收入与支出', 'PCE 通胀').replace('GDP 与企业利润', 'GDP / 企业利润').replace('纳指100年度重构与调权｜', '纳指年度调整 · ').replace('纳指100季度排名审查与调权｜', '纳指季度调整 · ');
}

/** Small month cells use familiar labels; the accessible name keeps the full title. */
export function mobileEventTitle(title: string): string {
  const labels: [RegExp, string][] = [
    [/非农/, '非农'], [/CPI/, 'CPI'], [/PCE/, 'PCE'], [/PPI/, 'PPI'], [/GDP/, 'GDP'],
    [/会议纪要/, '纪要'], [/FOMC/, 'FOMC'], [/VIX/, 'VIX'], [/期权|三巫/, '期权'],
    [/MSCI/, 'MSCI'], [/罗素/, '罗素'], [/纳指|纳斯达克/, '纳指'], [/标普/, '标普'],
    [/ISM.*制造/, '制造业'], [/ISM.*服务/, '服务业'], [/季度借款/, '借款额'], [/QRA/, 'QRA'],
    [/SLOOS/, 'SLOOS'], [/SCOOS/, 'SCOOS'], [/零售/, '零售'], [/褐皮书/, '褐皮书'],
    [/提前收盘/, '早收盘'], [/选举/, '选举'], [/税务|税款|税收/, '税务'], [/养老金/, '养老金'],
  ];
  return labels.find(([pattern]) => pattern.test(title))?.[1] || title;
}
