import { generateIndexMembershipEvents } from "./index-membership";
import type { CalendarEvent } from '../types';
import { INDEX_SOURCES } from '../data/index-rules';
import { addCalendarDays, addTradingDays, getMarketSession, isTradingDay, nextTradingDay, nthWeekday, previousTradingDay } from './calendar';

/** Operational rule dates, not an official constituent announcement feed. */
export function generateIndexEvents(year: number): CalendarEvent[] {
  // The catalog is a 2026 methodology snapshot, not a historical rules database.
  if (!Number.isInteger(year) || year < 2026 || year > 2100) return [];
  const events: CalendarEvent[] = [];
  for (const month of [3, 6, 9, 12]) {
    const quarter = `${year}-${String(month).padStart(2, '0')}`;
    const friday = nthWeekday(year, month, 5, 3);
    const effective = nextTradingDay(friday);
    const execution = previousTradingDay(effective);
    const announcement = addTradingDays(effective, -6);
    const annual = month === 12;
    const newReview = year > 2026 || month >= 6;
    const activity = annual ? '年度重构与调权' : newReview ? '季度排名审查与调权' : '季度权重维护';
    const nasdaqDescription = `${annual ? '12月年度选择含排名与原成员缓冲，' : newReview ? '适用2026新规：排名125名以外成员可能剔除，符合条件的前40大公司可能纳入；' : '2026年3月属于5月新规实施前的季度权重维护，不追溯套用新排名审查；'}只有满足方法论条件才产生增删或权重变化。按规则推算${announcement}收盘后公告观察、${execution}收盘执行观察、${effective}开盘生效；名单、最终权重、临时替换及延期必须以Nasdaq官方公告确认。${execution !== friday ? ` 第三周五${friday}休市，执行观察移至前一可交易收盘；生效仍按第三周五后首个交易日计算。` : ''}`;
    const common = {
      category: 'institutional' as const, impact: 'high' as const,
      source: INDEX_SOURCES.nasdaq100, symbols: ['NDX', 'QQQ', 'QQQM'], ruleId: 'index-nasdaq100',
      description: nasdaqDescription,
    };
    events.push({
      ...common, id: `index-ndx-announcement-${quarter}`, title: `纳指100${annual ? '年度重构' : '季度调整'}公告观察`,
      subtitle: '规则公告窗口 · 名单待官方确认', date: announcement, time: getMarketSession(announcement).closeTime,
      certainty: 'inferred', importance: 4,
      stages: stages(announcement, 3, 1, '核对官方公告', '第6个交易日前公告规则窗口；不代表系统已取得公告。'),
    });
    events.push({
      ...common, id: `index-ndx-close-${quarter}`, title: `纳指100${activity}｜收盘窗口`,
      subtitle: `收盘执行观察 · ${effective}开盘生效`, date: execution, time: getMarketSession(execution).closeTime,
      certainty: 'calculated', importance: annual ? 5 : 4,
      stages: stages(execution, 5, 2, '收盘竞价与跟踪偏离', '核对已公告的成分和权重变化，记录收盘量价；不把全部竞价成交归因于指数资金。'),
    });
    events.push({
      ...common, id: `index-ndx-effective-${quarter}`, title: `纳指100${activity}｜开盘生效`,
      subtitle: '正式生效规则节点 · 非新买卖信号', date: effective, time: '09:30', certainty: 'calculated', importance: annual ? 5 : 4,
      stages: stages(effective, 1, 3, '新篮子生效核对', '新篮子按规则在开盘生效；核对官方最终名单与ETF跟踪情况。'),
    });

    const spDescription = `S&P500/400/600按季度更新适用股数与IWF，RSP所跟踪的S&P500等权重指数同季重设目标权重。规则锚点为${friday}收盘后，日历展示${execution}最后可交易收盘观察、${effective}下一交易日开盘核对；${isTradingDay(friday) ? '' : '第三周五休市，前一交易日仅作操作观察锚点，特殊实施安排仍须官方确认；'}S&P500/400/600的成分增删没有固定季度日，委员会可随时另行公告。满足候选资格不保证纳入，现有成员不因短暂低于新增门槛而自动剔除。季度最终文件、实际生效日和任何公司变动均须S&P官方确认。`;
    const spCommon = {
      category: 'institutional' as const, impact: 'high' as const, certainty: 'calculated' as const, importance: 4 as const,
      source: INDEX_SOURCES.spPolicy, symbols: ['SPY', 'IVV', 'VOO', 'RSP', 'MDY', 'IJR'],
      description: spDescription, ruleId: 'index-sp-us',
    };
    events.push({
      ...spCommon, id: `index-sp-close-${quarter}`, title: '标普季度股数/流通比例与等权重调整｜收盘窗口',
      subtitle: '权重维护 · 成分增删另看官方公告', date: execution, time: getMarketSession(execution).closeTime,
      stages: stages(execution, 5, 2, '核对季度维护文件', '对照股数、IWF与等权重目标变化；不要将季度调权误读成固定换股。'),
    });
    events.push({
      ...spCommon, id: `index-sp-effective-${quarter}`, title: '标普季度维护｜下一交易日开盘核对',
      subtitle: '核对实施结果 · 无固定季度纳入名单', date: effective, time: '09:30',
      stages: stages(effective, 1, 2, '核对更新后的篮子', '具体实施时点仍按官方通知，系统节点用于下一交易日结果核对。'),
    });
  }
  return events.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || a.id.localeCompare(b.id));
}

function stages(date: string, before: number, after: number, title: string, description: string): CalendarEvent['stages'] {
  return {
    before: { start: addTradingDays(date, -before), end: addCalendarDays(date, -1), title: '官方材料与条件核验', description: '此为规则观察窗口，并非已观测到机构提前建仓。', checks: ['核对指数商方法论与本次公告', '记录名单是否已确认、参考日与生效时刻', '区分增删成分与仅调整权重'] },
    during: { start: date, end: date, title, description, checks: ['核对官方最终文件与节假日安排', '分别记录公告、收盘执行与开盘生效', '记录成交、点差与跟踪误差，不预设方向'] },
    after: { start: addCalendarDays(date, 1), end: addTradingDays(date, after), title: '实施结果复核', description: '复核实际变更、临时例外及数据修订；异常成交的归因仍需证据。', checks: ['核对实际成员与权重', '记录是否延期或临时替换', '保留来源与观察结果'] },
  };
}

/** Rule windows and verified membership notices remain distinguishable. */
export function generateIndexCalendarEvents(year:number):CalendarEvent[]{return [...generateIndexEvents(year),...generateIndexMembershipEvents(year)].sort((a,b)=>a.date.localeCompare(b.date)||(a.time||"").localeCompare(b.time||"")||a.id.localeCompare(b.id));}
