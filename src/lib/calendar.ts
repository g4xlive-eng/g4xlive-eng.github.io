import type { CalendarEvent, EventCategory, EventCertainty, EventPhase, EventSource, EventStage, MarketSession } from '../types';
import { CPI_DATES, FOMC_DATES, NFP_DATES, SOURCES } from '../data/official-events';

const DAY = 86_400_000;
const parseDate = (value: string) => new Date(`${value}T12:00:00Z`);
export const isoDate = (date: Date) => date.toISOString().slice(0, 10);
export function addCalendarDays(date: string, days: number): string { return isoDate(new Date(parseDate(date).getTime() + days * DAY)); }
export function nthWeekday(year: number, month: number, weekday: number, n: number): string {
  const first = new Date(Date.UTC(year, month - 1, 1, 12));
  return isoDate(new Date(Date.UTC(year, month - 1, 1 + (weekday - first.getUTCDay() + 7) % 7 + 7 * (n - 1), 12)));
}
function lastWeekday(year: number, month: number, weekday: number): string {
  const last = new Date(Date.UTC(year, month, 0, 12));
  return isoDate(new Date(last.getTime() - ((last.getUTCDay() - weekday + 7) % 7) * DAY));
}
function easterSunday(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = (h + l - 7 * m + 114) % 31 + 1;
  return isoDate(new Date(Date.UTC(year, month - 1, day, 12)));
}
function observed(date: string, newYear = false): string {
  const weekday = parseDate(date).getUTCDay();
  // NYSE makes an explicit exception for New Year's Day falling on Saturday:
  // December 31 is OPEN, unlike a standard federal observed-holiday calendar.
  return weekday === 0 ? addCalendarDays(date, 1) : weekday === 6 && !newYear ? addCalendarDays(date, -1) : date;
}
const holidayCache = new Map<number, Map<string, string>>();
export function getMarketHolidays(year: number): Map<string, string> {
  const existing = holidayCache.get(year); if (existing) return new Map(existing);
  const holidays = new Map<string, string>([
    [observed(`${year}-01-01`, true), '元旦'],
    [nthWeekday(year, 1, 1, 3), '马丁·路德·金纪念日'],
    [nthWeekday(year, 2, 1, 3), '华盛顿诞辰'],
    [addCalendarDays(easterSunday(year), -2), '耶稣受难日'],
    [lastWeekday(year, 5, 1), '阵亡将士纪念日'],
    [observed(`${year}-06-19`), '六月节'],
    [observed(`${year}-07-04`), '独立日'],
    [nthWeekday(year, 9, 1, 1), '劳动节'],
    [nthWeekday(year, 11, 4, 4), '感恩节'],
    [observed(`${year}-12-25`), '圣诞节'],
  ]);
  if (year === 2025) holidays.set('2025-01-09', '全国哀悼日 · Jimmy Carter');
  holidayCache.set(year, holidays);
  return new Map(holidays);
}
export function getMarketSession(date: string): MarketSession {
  const year = Number(date.slice(0, 4)), weekday = parseDate(date).getUTCDay();
  const holiday = getMarketHolidays(year).get(date);
  if (weekday === 0 || weekday === 6 || holiday) return { isTradingDay: false, holiday: holiday || '周末休市', closeTime: '16:00', earlyClose: false };
  const earlyClose = date === addCalendarDays(nthWeekday(year, 11, 4, 4), 1) || date === `${year}-07-03` || date === `${year}-12-24`;
  return { isTradingDay: true, closeTime: earlyClose ? '13:00' : '16:00', earlyClose };
}
export const isTradingDay = (date: string) => getMarketSession(date).isTradingDay;
export function addTradingDays(date: string, count: number): string {
  if (!Number.isInteger(count)) throw new Error('交易日偏移量必须为整数');
  let result = date, remaining = Math.abs(count);
  while (remaining > 0) { result = addCalendarDays(result, Math.sign(count)); if (isTradingDay(result)) remaining--; }
  return result;
}
export function previousTradingDay(date: string, inclusive = false): string {
  return inclusive && isTradingDay(date) ? date : addTradingDays(date, -1);
}
export function nextTradingDay(date: string, inclusive = false): string {
  return inclusive && isTradingDay(date) ? date : addTradingDays(date, 1);
}
export function tradingDayDistance(from: string, to: string): number {
  let date = from, count = 0; const step = from < to ? 1 : -1;
  while (date !== to) { date = addCalendarDays(date, step); if (isTradingDay(date)) count += step; }
  return count;
}
export function getEventPhase(event: CalendarEvent, date: string): EventPhase {
  // Phases are continuous observation ranges bounded by trading-day endpoints.
  // A weekend inside a range keeps that phase; it does not become a market session.
  // Range events can have many 'during' dates before event.date (the final anchor).
  for (const phase of ['during', 'before', 'after'] as const) {
    const stage = event.stages[phase];
    if (date >= stage.start && date <= stage.end) return phase;
  }
  return 'inactive';
}

const newYorkWallFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
function wallParts(instant: number): Record<string, string> {
  return Object.fromEntries(newYorkWallFormatter.formatToParts(new Date(instant)).map(part => [part.type, part.value]));
}
/** Resolve New York wall-clock input by round trip, not by the day's noon offset.
 * Spring-forward gaps are rejected. A repeated fall-back time deliberately uses
 * its first occurrence and returns a message so the caller can show that choice. */
export function inspectEventTime(date: string, time: string): { instant: Date; ambiguous: boolean; message?: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new RangeError('请输入有效的日期与24小时制时间。');
  }
  const wall = Date.parse(`${date}T${time}:00Z`);
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 10) !== date) {
    throw new RangeError('日期不存在，请重新选择。');
  }
  // Sampling both sides of the date finds the offsets before and after a DST
  // transition. Every candidate must then round-trip to the exact input minute.
  const offsets = new Set<number>();
  for (const hours of [-36, -12, 0, 12, 36]) {
    const probe = wall + hours * 3_600_000;
    const p = wallParts(probe);
    offsets.add(Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - probe);
  }
  const candidates = [...offsets].map(offset => wall - offset).filter(candidate => {
    const p = wallParts(candidate);
    return `${p.year}-${p.month}-${p.day}` === date && `${p.hour}:${p.minute}` === time;
  }).sort((a, b) => a - b);
  if (!candidates.length) throw new RangeError('该美东时刻因夏令时跳时而不存在，请选择其他时间。');
  const ambiguous = candidates.length > 1;
  return {
    instant: new Date(candidates[0]), ambiguous,
    ...(ambiguous ? { message: '该美东时间在夏令时结束日出现两次，当前采用较早的一次。' } : {}),
  };
}
export function eventDateTime(date: string, time: string): Date {
  return inspectEventTime(date, time).instant;
}
export function formatEventTime(date: string, time: string | undefined, timeZone = 'America/New_York'): string {
  if (!time) return '全天';
  // Existing imported records may contain a wall time that used to be accepted
  // during a DST gap. Keep that record readable while requiring correction.
  let instant: Date;
  try { instant = eventDateTime(date, time); }
  catch { return '时间待修正（美东时刻无效）'; }
  const formatted = new Intl.DateTimeFormat('zh-CN', { timeZone, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(instant);
  return `${formatted} ${timeZone === 'America/New_York' ? 'ET' : timeZone === 'Asia/Shanghai' ? '北京' : ''}`.trim();
}
export function dateInTimeZone(date: Date, timeZone = 'America/New_York'): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  return `${parts.find(p=>p.type==='year')?.value}-${parts.find(p=>p.type==='month')?.value}-${parts.find(p=>p.type==='day')?.value}`;
}

type EventSpec = {
  id: string; title: string; subtitle?: string; date: string; time?: string;
  category: EventCategory; certainty: EventCertainty; source: EventSource;
  description: string; symbols?: string[]; ruleId?: string;
  impact?: 'high'|'medium'|'low'; beforeDays?: number; afterDays?: number;
  beforeText?: string; duringText?: string; afterText?: string;
  checks?: [string[], string[], string[]];
  duringStart?: string; duringEnd?: string; beforeStart?: string; afterEnd?: string;
};
function createEvent(spec: EventSpec): CalendarEvent {
  const start = spec.duringStart || spec.date, end = spec.duringEnd || spec.date;
  const commonChecks: [string[], string[], string[]] = spec.checks || [
    ['核对官方时间与最新变更', '记录价格、成交量及波动率基线'],
    ['区分已发布事实与市场解读', '保留量价与期限结构证据'],
    ['对照事件前基线复盘', '检查观察假设是否失效'],
  ];
  const stage = (start: string, end: string, title: string, description: string, checks: string[]): EventStage => ({ start, end, title, description, checks });
  return {
    id: spec.id, title: spec.title, subtitle: spec.subtitle, date: spec.date, time: spec.time,
    category: spec.category, impact: spec.impact || 'high', certainty: spec.certainty, source: spec.source,
    description: spec.description, symbols: spec.symbols || ['SPY', 'QQQ'], ruleId: spec.ruleId || spec.id.replace(/-\d{4}.*/, ''),
    stages: {
      before: stage(spec.beforeStart || addTradingDays(start, -(spec.beforeDays ?? 3)), previousTradingDay(start), 'T−N · 提前观察', spec.beforeText || '提前整理预期与对冲指标；日历本身不能识别真实仓位。', commonChecks[0]),
      during: stage(start, end, 'T0 · 事件执行', spec.duringText || '核对事件事实与盘面反应，避免将时间重合直接归因为机构行为。', commonChecks[1]),
      after: stage(nextTradingDay(end), spec.afterEnd || addTradingDays(end, spec.afterDays ?? 3), 'T+N · 事后验证', spec.afterText || '跟踪预期差和持续性；不假定事件后必然反转。', commonChecks[2]),
    },
  };
}

export function generateCalendar(year: number): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (let month = 1; month <= 12; month++) {
    const opex = previousTradingDay(nthWeekday(year, month, 5, 3), true);
    const quarter = [3, 6, 9, 12].includes(month);
    events.push(createEvent({
      id: `${quarter ? 'triple-witching' : 'monthly-opex'}-${opex}`, date: opex, time: '16:00',
      title: quarter ? '季度三巫日' : '月度期权交割', subtitle: quarter ? 'Triple Witching' : 'Monthly OpEx',
      category: 'derivatives', certainty: 'calculated', source: SOURCES.cboe,
      description: '按第三个周五并向前处理交易所休市推算。不同合约有 AM / PM 结算差异，16:00 仅代表股票常规收盘观察锚点，不代表所有期权结算时刻。',
      beforeDays: quarter ? 5 : 4, afterDays: quarter ? 5 : 3,
      beforeText: '观察展期、成交集中度与 GEX。只有正 Gamma 等条件获数据支持时，才讨论磁吸假设。',
      duringText: '记录实际到期结构、成交量和收盘失衡。交割规模与方向需要期权链或供应商数据。',
      afterText: '检验到期后的波动率与趋势变化；不预设脆弱窗口必然下跌。',
      checks: [['核对合约 AM / PM 结算', '等待 GEX 与到期持仓数据'], ['记录收盘竞价与现货偏离', '确认实际展期量'], ['比较前后已实现波动率', '记录趋势延续或反转']],
    }));
    const nextMonth = month === 12 ? 1 : month + 1, nextYear = month === 12 ? year + 1 : year;
    // The 30 days are CALENDAR days. Adjust the reference Friday FIRST;
    // e.g. June 2026 SPX holiday => May 2026 VIX settlement is Tuesday May 19.
    const referenceFriday = previousTradingDay(nthWeekday(nextYear, nextMonth, 5, 3), true);
    const vixDate = previousTradingDay(addCalendarDays(referenceFriday, -30), true);
    events.push(createEvent({
      id: `vix-expiration-${vixDate}`, date: vixDate, time: '09:30', title: 'VIX 月度结算', subtitle: 'VIX Settlement · SOQ',
      category: 'derivatives', certainty: 'calculated', source: SOURCES.cboe, symbols: ['VIX', 'SPX', 'SPY'],
      beforeDays: 2, afterDays: 2,
      description: '以下月第三个周五对应的 SPX 到期日为基准，先处理休市再减 30 个自然日；结算日休市再前移。SOQ 依成分期权开盘过程计算，不保证 09:30 即发布完毕。',
      beforeText: '观察近远端波动率与到期持仓；未接数据时不推断做市商方向。',
      duringText: '核对 SOQ 与现货 VIX 的差异；结算并不自动触发指数反弹。',
      afterText: '检验期限结构是否恢复与波动率是否变化，记录假设成败。',
    }));
    if (quarter) {
      const end = previousTradingDay(isoDate(new Date(Date.UTC(year, month, 0, 12))), true);
      events.push(createEvent({
        id: `pension-rebalance-${end}`, date: end, time: '16:00', title: '养老金季末再平衡观察', subtitle: 'Quarter-end Rebalance',
        category: 'institutional', certainty: 'inferred', source: SOURCES.model, symbols: ['SPY', 'TLT'], impact: 'medium',
        duringStart: addTradingDays(end, -4), beforeDays: 5, afterDays: 2,
        description: '按季度最后 5 个交易日设置观察窗口。方向、规模与是否执行依各机构策略，不能从固定日历或股债收益差直接确认。',
        beforeText: '准备 SPY 与 TLT 的当季总回报。±5 个百分点仅是手册自定义观察阈值，尚未回测。',
        duringText: '检查股债收益差、ETF 流量和收盘竞价。存在养老金以外的解释，不自动判定百亿级买卖盘。',
        afterText: '复核季度再平衡假设；保留未触发和反向样本。',
      }));
    }
  }
  for (const md of FOMC_DATES[year] || []) events.push(createEvent({
    id: `fomc-${year}-${md}`, date: `${year}-${md}`, time: '14:00', title: 'FOMC 利率决议', subtitle: 'Federal Open Market Committee',
    category: 'macro', certainty: 'official', source: SOURCES.fed, beforeDays: 5, afterDays: 3,
    description: '日期来自美联储官方会议表，锚定会议第二天决议。常规决议 14:00 ET、新闻发布会 14:30 ET。事件结果及盘面方向未知。',
    beforeText: '对比利率预期与期权隐含波动，检查官员禁言安排；不将媒体文章视为官方信号。',
    duringText: '分别记录决议文本、经济预测（如有）和新闻发布会，观察预期差。',
    afterText: '验证价格与收益率反应的持续性；“周四必反转”不属于已验证规则。',
  }));
  for (const md of CPI_DATES[year] || []) events.push(createEvent({
    id: `cpi-${year}-${md}`, date: `${year}-${md}`, time: '08:30', title: '美国 CPI 发布', subtitle: 'Consumer Price Index',
    category: 'macro', certainty: 'official', source: SOURCES.cpi, beforeDays: 2, afterDays: 2,
    description: 'BLS 官方发布日程快照。记录值、预期与修订需另行接入，当前只提供时间和复盘框架。',
    beforeText: '记录共识、前值及 ATM 跨式隐含幅度；缺数据时保持待验证。',
    duringText: '分别核对总项与核心通胀月率、年率，观察国债收益率与指数反应。',
    afterText: '检查最初反应是否延续，区分通胀事实与利率路径推断。',
  }));
  for (const md of NFP_DATES[year] || []) events.push(createEvent({
    id: `nfp-${year}-${md}`, date: `${year}-${md}`, time: '08:30', title: '美国非农就业报告', subtitle: 'Employment Situation',
    category: 'macro', certainty: 'official', source: SOURCES.nfp, beforeDays: 2, afterDays: 2,
    description: 'BLS 官方发布时间；不机械套用“每月首个周五”。股市休市时仍可能发布（如 2027 年耶稣受难日）。',
    duringText: '同时核对新增就业、失业率、时薪及前月修订，避免只读单一指标。',
  }));
  const octoberEnd = previousTradingDay(`${year}-10-31`, true);
  events.push(createEvent({
    id: `fund-tax-window-${octoberEnd}`, date: octoberEnd, time: '16:00', title: '共同基金税务观察窗口', subtitle: 'Tax-loss Harvesting · Model',
    category: 'institutional', certainty: 'inferred', source: SOURCES.irs, impact: 'medium',
    duringStart: nextTradingDay(`${year}-10-15`, true), beforeDays: 3, afterDays: 5,
    description: '10 月 31 日涉及 IRC 4982 资本利得计量，并非所有基金统一财年结束。法规涉及 98.2% 资本利得与 98% 普通收入等规则；是否发生税损交易必须验证，11 月资金不保证回流。',
    beforeText: '整理年内弱势股与基金实际税务安排，不根据跌幅自动识别税务抛盘。',
    duringText: '观察异常量价、基金公告与板块相对强弱。窗口为手册研究模型，非官方交易日程。',
    afterText: '核验抛压与资金流是否变化，不假定新月份自动清除卖压或形成反转。',
  }));
  events.push(createEvent({
    id: `yearend-tax-${year}`, date: previousTradingDay(`${year}-12-20`, true), title: '年末税损观察窗口', subtitle: 'Year-end Tax-loss · Model',
    category: 'institutional', certainty: 'inferred', source: SOURCES.model, impact: 'medium',
    duringStart: nextTradingDay(`${year}-12-10`, true), beforeDays: 3, afterDays: 3,
    description: '12 月 10–20 日是用户手册指定的研究窗口，并非统一税务交易截止日。实际卖出与回补日期取决于投资者安排。',
  }));
  const finalDay = previousTradingDay(`${year}-12-31`, true);
  const januarySecond = addTradingDays(finalDay, 2);
  events.push(createEvent({
    id: `seasonal-seven-${year}`, date: finalDay, title: '跨年 5+2 交易日观察', subtitle: 'Seasonal Window · Hypothesis',
    category: 'institutional', certainty: 'inferred', source: SOURCES.model, impact: 'low',
    duringStart: addTradingDays(finalDay, -4), duringEnd: januarySecond, beforeDays: 2, afterDays: 2,
    description: '覆盖当年最后 5 个与次年最初 2 个实际交易日。季节性属于待回测假设，不代表上涨概率或收益承诺。',
  }));
  // A prior-year window must remain visible on the first two sessions of January.
  const priorEnd = previousTradingDay(`${year - 1}-12-31`, true);
  events.push(createEvent({
    id: `seasonal-seven-${year - 1}`, date: priorEnd, title: '跨年 5+2 交易日观察', subtitle: 'Seasonal Window · Hypothesis',
    category: 'institutional', certainty: 'inferred', source: SOURCES.model, impact: 'low',
    duringStart: addTradingDays(priorEnd, -4), duringEnd: addTradingDays(priorEnd, 2), beforeDays: 2, afterDays: 2,
    description: '承接上年最后 5 个交易日至本年最初 2 个交易日的季节性研究窗口。无方向结论。',
  }));
  if (year === 2026) {
    for (const md of ['04-15','06-15','09-15','12-15']) events.push(createEvent({
      id: `corporate-tax-2026-${md}`, date: `2026-${md}`, title: md === '04-15' ? '美国个人年报 / 企业预缴税截止' : '美国企业季度预缴税截止', subtitle: 'Tax Due Date · Liquidity Observation',
      category: 'macro', certainty: 'official', source: SOURCES.tax, impact: 'medium', beforeDays: 5, afterDays: 3, symbols: ['SPY', 'QQQ', 'BTC'],
      description: 'IRS 2026 常规日历年纳税安排：公司预缴为 4/6/9/12 月第 15 日；个人预缴最后一期为次年 1 月，而非 12 月。灾害延期与其他特殊情况另计。日期已核实，资金抽离与回流仅为待验证假设。',
      beforeText: '记录 TGA、银行准备金和资金市场指标；提前 5 个交易日只是观察区间，不代表确定抽水规模。',
      duringText: '核对实际税收流入，区分应缴税截止与实际现金流发生日。',
      afterText: '跟踪财政支出与准备金变化，不能假定 T+3 资金必然回流。',
    }));
    for (const [date, time, title] of [
      ['2026-11-02', '15:00', '财政部季度借款估计'],
      ['2026-11-04', '08:30', 'QRA 季度再融资公告'],
    ]) events.push(createEvent({
      id: `treasury-qra-${date}`, date, time, title, subtitle: 'US Treasury · Quarterly Refunding',
      category: 'macro', certainty: 'official', source: SOURCES.treasury, beforeDays: 3, afterDays: 3,
      description: '日期来自财政部公告日程。借款总额与券种配置属于不同发布时间，不套用“1/4/7/10 月最后一周”。',
      duringText: '核对净借款预估、长短债发行安排与市场预期差，观察收益率曲线。',
      afterText: '结合实际拍卖、TGA 与准备金数据验证流动性变化；公告本身不等于即时资金抽离。',
    }));
    events.push(createEvent({
      id: 'us-midterms-2026', date: '2026-11-03', title: '美国中期选举', subtitle: 'US Midterm Elections',
      category: 'macro', certainty: 'official', source: SOURCES.election, beforeDays: 5, afterDays: 5,
      description: '全国大选日期已由 FEC 日程确认；各州投票结束与计票进度不同，不设置统一开奖时刻，不预设国会格局。',
      beforeText: '记录事件风险溢价及流动性；没有期权数据时不自动触发 IV 坍塌判定。',
      duringText: '区分正式结果、媒体预测与未决席位；观察波动率与跨资产反应。',
      afterText: '验证政策预期变化和价格反应。事件落地并不保证 IV 下降或资产上涨。',
    }));
    for (const [date, title, impact] of [
      ['2026-06-26', '罗素指数重构生效 · 6月', 'high'],
      ['2026-11-13', '罗素重构初步名单', 'medium'],
      ['2026-11-20', '罗素重构名单更新', 'medium'],
      ['2026-11-27', '罗素重构名单更新', 'medium'],
      ['2026-12-04', '罗素重构名单更新', 'medium'],
      ['2026-12-11', '罗素指数重构生效 · 12月', 'high'],
    ] as const) events.push(createEvent({
      id: `russell-${date}`, date, time: getMarketSession(date).closeTime, title, subtitle: 'FTSE Russell · Semi-annual Review',
      category: 'institutional', certainty: 'official', source: SOURCES.russell, impact, symbols: ['IWM', 'IWB', 'VTWO'], beforeDays: 5, afterDays: 3,
      description: '2026 年罗素美国指数改为 6 月与 12 月半年度重构。12 月调整于 12/11 收盘后生效；11/13 为初步名单，11/20、11/27、12/4 更新。名单发布为收盘后安排，所列时间只作收盘观察锚点。',
      beforeText: '核对官方纳入剔除名单及更新。未接名单持仓数据前不推断被动资金买卖方向。',
      duringText: '记录公告变更、收盘量与价格偏离；注意 11/27 为 13:00 ET 提前收市。',
      afterText: '比较事件前后成交与跟踪误差，不将价格回落当成必然规律。',
    }));
  }
  return events.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || a.id.localeCompare(b.id));
}
export const generateEvents = generateCalendar;
