import type { CalendarEvent } from '../types';
import { getEventPriority, type ImportanceStars } from './event-priority';

export const IMPORTANCE_LEVELS = [
  { stars: 5, label: '核心' },
  { stars: 4, label: '重点' },
  { stars: 3, label: '常规' },
  { stars: 2, label: '辅助' },
  { stars: 1, label: '背景' },
] as const;

export function importanceLabel(stars: ImportanceStars): string {
  return IMPORTANCE_LEVELS.find(level => level.stars === stars)!.label;
}

export interface ResearchImportance {
  stars: ImportanceStars;
  label: string;
  basis: 'corporate-max' | 'event';
  description: string;
}

/** Display/filter priority only. Existing market, sector and urgency values stay independent. */
export function getResearchImportance(event: CalendarEvent, referenceDate: string): ResearchImportance {
  if (event.corporate) {
    const stars = Math.max(event.corporate.marketStars, event.corporate.sectorStars) as ImportanceStars;
    return {
      stars, label: importanceLabel(stars), basis: 'corporate-max',
      description: `研究分档${stars}星 · ${importanceLabel(stars)}；按市场与行业星级的较高值筛选和排序，行业高星不等于大盘高影响，不表示涨跌方向。`,
    };
  }
  const { stars } = getEventPriority(event, referenceDate);
  return {
    stars, label: importanceLabel(stars), basis: 'event',
    description: `研究分档${stars}星 · ${importanceLabel(stars)}；沿用事件重要性，不表示涨跌方向或时间紧迫程度。`,
  };
}
