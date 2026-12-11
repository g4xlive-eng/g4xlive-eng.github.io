import type { CalendarEvent, EventPhase } from '../types';
import { getEventPhase, tradingDayDistance } from './calendar';

export type ImportanceStars = 1 | 2 | 3 | 4 | 5;
export interface EventPriorityValue {
  stars: ImportanceStars;
  urgency: number;
  label: string;
  /** Signed US trading-day distance to the anchor, not elapsed calendar days. */
  days: number;
  phase: EventPhase;
  reason: string;
}

function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
}

/** Editorial research priority, not a return forecast, risk score or probability. */
function importance(event: CalendarEvent): { stars: ImportanceStars; reason: string } {
  const configured = (event as CalendarEvent & { importance?: number }).importance;
  if (configured !== undefined && Number.isInteger(configured) && configured >= 1 && configured <= 5) {
    return { stars: configured as ImportanceStars, reason: '按事件维护者设置的研究重要性分档' };
  }
  const text = `${event.ruleId || ''} ${event.id} ${event.title} ${event.subtitle || ''}`.toLowerCase();
  if (event.category === 'custom') {
    return { stars: event.impact === 'high' ? 4 : event.impact === 'low' ? 2 : 3, reason: '按个人事件填写的影响级别分档' };
  }
  if (/fomc|cpi|nonfarm|\bnfp\b|非农|利率决议|\bpce\b|个人消费支出物价/.test(text) && !/minutes|纪要/.test(text)) {
    return { stars: 5, reason: '核心利率、通胀或就业事件，列为最高研究关注级别' };
  }
  if (/(reconstitut|成分|重构|纳入|剔除)/.test(text) && /(nasdaq|纳斯达克|标普|s&p|russell|罗素|msci)/.test(text)) {
    return { stars: 5, reason: '指数成分调整关系被动跟踪与名单核验，列为重点事件' };
  }
  if (/opex|witching|vix|期权交割|三巫|再平衡|rebalance|\bgdp\b|\bqra\b|纪要|minutes|国债拍卖/.test(text)) {
    return { stars: 4, reason: '重要交割、调权或宏观节点，需重点安排观察' };
  }
  if (event.certainty === 'inferred') return { stars: event.impact === 'low' ? 2 : 3, reason: '研究模型窗口，需额外数据验证实际影响' };
  return { stars: event.impact === 'high' ? 4 : event.impact === 'medium' ? 3 : 2, reason: '依据事件影响级别进行研究分档' };
}

/** Date-granularity urgency. Progress means proximity to an event, never the
 * probability of a move. After-event observation deliberately resets to zero. */
export function getEventPriority(event: CalendarEvent, referenceDate: string): EventPriorityValue {
  const level = importance(event);
  if (!validDate(event.date) || !validDate(referenceDate)) {
    return { stars: level.stars, urgency: 0, label: '日期待核验', days: 0, phase: 'inactive', reason: `${level.reason}；日期无效，暂不计算时间紧迫度。` };
  }
  const days = tradingDayDistance(referenceDate, event.date);
  if ((event as CalendarEvent & { scheduleStatus?: string }).scheduleStatus === 'cancelled') {
    return { stars: level.stars, urgency: 0, label: '日程已取消', days, phase: 'inactive', reason: '官方已取消该日程，不参与时间紧迫排序。' };
  }
  const phase = getEventPhase(event, referenceDate);
  if (event.date < referenceDate) {
    const label = phase === 'after' ? '事后验证' : referenceDate < event.stages.after.start ? '等待事后验证' : '观察窗口已结束';
    return { stars: level.stars, urgency: 0, label, days, phase, reason: `${level.reason}；事件日已过，当前用于核验证据，时间紧迫度不代表市场风险。` };
  }
  if (event.date === referenceDate) {
    return { stars: level.stars, urgency: 100, label: '今日事件', days: 0, phase, reason: `${level.reason}；今天到达事件锚点，仅表示时间临近，不代表结果或方向。` };
  }
  if (phase === 'during') {
    return { stars: level.stars, urgency: 90, label: `执行窗口中 · 余${Math.max(0, days)}个交易日`, days, phase, reason: `${level.reason}；已进入多日执行观察区间，需核对实际执行和来源。` };
  }
  const urgency = days <= 1 ? 92 : days <= 2 ? 82 : days <= 5 ? 65 : days <= 10 ? 45 : days <= 20 ? 25 : 10;
  const label = `距事件${Math.max(0, days)}个交易日`;
  return { stars: level.stars, urgency, label, days, phase, reason: `${level.reason}；${label}${phase === 'before' ? '，已进入提前观察窗口' : '，尚未进入提前观察窗口'}。紧迫度仅按交易日倒计时分档。` };
}
