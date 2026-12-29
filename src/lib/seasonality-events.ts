import type { CalendarEvent, EventSource, EventStage } from '../types';
import {
  addCalendarDays,
  addTradingDays,
  isTradingDay,
  nextTradingDay,
  nthWeekday,
  previousTradingDay,
  tradingDayDistance,
} from './calendar';

const VERIFIED_AT = '2026-12-28';
const RECENT_ADDED_AT = '2026-12-29T06:55:00.000Z';

const SEASONAL_SOURCES: Record<string, EventSource> = {
  nyseFlow: {
    name: 'NYSE 交易日历与机构席位流动性季节模型',
    url: 'https://www.nyse.com/trade/hours-calendars',
    verifiedAt: VERIFIED_AT,
  },
  almanac: {
    name: '美股机构资金周期与季节性统计框架 (ICMF Seasonality)',
    url: 'https://www.nyse.com/markets/hours-calendars',
    verifiedAt: VERIFIED_AT,
  },
  buyback: {
    name: 'SEC Rule 10b-18 / 10b5-1 财报季企业回购窗口模型',
    url: 'https://www.sec.gov/rules-regulations/2022/12/insider-trading-arrangements-and-related-disclosures',
    verifiedAt: VERIFIED_AT,
  },
  irsTax: {
    name: 'IRS 法定纳税期限与洗售规则 (IRC §1091 / §4982)',
    url: 'https://www.irs.gov/publications/p509',
    verifiedAt: VERIFIED_AT,
  },
};

export interface MonthSeasonalityProfile {
  month: number;
  name: string;
  deskState: string;
  historicalBias: string;
  summary: string;
  keyRisk: string;
}

export const MONTH_SEASONALITY_PROFILES: MonthSeasonalityProfile[] = [
  {
    month: 1,
    name: '一月 · 主力收假归位与年度配置建仓月',
    deskState: '主力满员回归 · 全年风险预算重启',
    historicalBias: '上中旬中小盘/超跌回补活跃，下旬入年报回购静默期',
    summary: '元旦后首个完整交易周华尔街基金经理与一级做市会员全面返场，401(k)/养老金年初新资金进场；同时存在上年高浮盈龙头跨年递延止盈换手与税损超跌股回补（一月效应）。',
    keyRisk: '1月中旬起进入Q4年报前企业回购静默期峰值，且跨年递延止盈税盘易令上年高拥挤赢家股剧烈换手。',
  },
  {
    month: 2,
    name: '二月 · 回购重启与月度期权交割后消化月',
    deskState: '科技巨头财报后回购买盘开闸 · 下旬风偏降温',
    historicalBias: '上半月回购托底偏稳，2月OPEX后常迎开年涨幅消化',
    summary: '上旬核心科技年报落地后企业自由裁量回购买盘重新开闸；但2月期权交割（总统日长周末前后）后，年初配置高峰过去，历史上常进入开年首轮估值与获利盘消化窗口。',
    keyRisk: '2月OPEX后正Gamma缓冲消退，高拥挤板块易出现波动率抬升。',
  },
  {
    month: 3,
    name: '三月 · 一季末机构再平衡与三巫日交割月',
    deskState: '一级席位活跃 · 季末股债再平衡主导',
    historicalBias: '上中旬围绕FOMC与三巫日波动，季末看养老金股债调仓',
    summary: 'Q1季度三巫日期权期货集中展期，下旬进入Q1财报前回购静默期及养老金季末股债再平衡窗口。',
    keyRisk: '若Q1股市大幅跑赢债市，季末最后5个交易日需留意养老金被动减股增债再平衡卖盘。',
  },
  {
    month: 4,
    name: '四月 · 报税季抽水测试与Q1财报催化月',
    deskState: '上半月受4/15缴税流动性约束 · 下半月财报驱动',
    historicalBias: '传统11–4月强势半年收官月，报税日落地后流动性压力缓和',
    summary: '4月15日报税截止日前纳税人变现缴税推升财政部TGA账户、短期抽离银行准备金；中下旬Q1大型科技股财报接棒成为主导催化。',
    keyRisk: '4月上旬回购静默期叠加4/15缴税抽水，高Beta资产易受流动性收紧测试。',
  },
  {
    month: 5,
    name: '五月 · 财报后回购开闸与夏季半年度切换月',
    deskState: '上旬回购买盘恢复 · 阵亡将士纪念日后转入夏令节奏',
    historicalBias: '5–10月传统低风偏半年度起点，资金偏好向确定性现金流收敛',
    summary: '5月初Q1财报过半企业回购重新开闸；月末阵亡将士纪念日长周末后北美正式进入夏季交易员轮休模式。',
    keyRisk: '题材股与缺乏盈利支撑的高弹性资产在5–10月容错率通常低于冬季半年周期。',
  },
  {
    month: 6,
    name: '六月 · 半年末机构排名考核与罗素重构月',
    deskState: '初夏轮休开启 · 下旬被动指数调仓成交激增',
    historicalBias: '上中旬偏平淡，下旬三巫日、罗素半年度重构与半年末粉饰交织',
    summary: '6月第三个周五季度三巫日后，紧接罗素指数半年度重构收盘竞价洪峰及上半年机构业绩考核/养老金再平衡。',
    keyRisk: '半年末粉饰账面（Window Dressing）与被动调仓完成后，7月初易现短期均值回归。',
  },
  {
    month: 7,
    name: '七月 · 下半年配置开局与中报回购静默月',
    deskState: '上半月下半年新资金配置 · 中旬起中报静默',
    historicalBias: '7月上半月历史胜率偏强（科技巨头中报前抢跑），下旬分化加剧',
    summary: '独立日假期前后交投清淡，7月前两周常受下半年机构再配置支撑；7月中旬进入Q2中报回购静默期峰值，完全转向业绩与指引兑现。',
    keyRisk: '中报季前若科技板块温度已处80分以上过热区，需严防“利好兑现（Sell the News）”。',
  },
  {
    month: 8,
    name: '八月 · 盛夏主力休假低谷与薄盘口波动放大月',
    deskState: '欧美基金经理全年休假最高峰 · 盘口深度极薄',
    historicalBias: '现货量能萎缩，薄盘口遇宏观冲击易引发VIX急升',
    summary: '8月中下旬欧美主力交易员集中休年假，全市场挂单深度处于全年低谷（仅次于圣诞周），同时叠加杰克逊霍尔全球央行年会政策预期博弈。',
    keyRisk: '薄流动性环境下突发汇率/利率冲击极易触发波动率期限结构倒挂（VIX9D > VIX）与急跌。',
  },
  {
    month: 9,
    name: '九月 · 劳动节主力全面返场与全年统计最弱季节窗',
    deskState: '夏休结束主力满员归位 · 秋季投委会调仓与发债洪峰',
    historicalBias: '标普500百年统计平均表现最弱月份，尤以9月三巫日后双周最脆弱',
    summary: '劳动节后首个周二华尔街主力全面返场审视全年仓位；企业债秋季集中发行抽水、9/15企业缴税、Q3回购静默与共同基金财年前清仓四重因素叠加。',
    keyRisk: '9月季度三巫日后的两周为全年统计波动率最高、季节性最脆弱窗口。',
  },
  {
    month: 10,
    name: '十月 · 共同基金税务结算收官与秋季波动筑底月',
    deskState: '机构调仓密集 · 10/31共同基金资本利得统计截止',
    historicalBias: '波动率中枢高，但历史上多次在10月中下旬完成秋季洗盘筑底',
    summary: '上中旬处于Q3财报回购静默期及共同基金（IRC §4982，10月31日截止）税损卖盘冲刺期；下旬科技巨头财报落地后抛压渐近尾声。',
    keyRisk: '年内大幅亏损股在10月中下旬易受基金机械性税损清仓压制。',
  },
  {
    month: 11,
    name: '十一月 · 机构新财年开启与万亿回购解禁黄金月',
    deskState: '主力做多意愿最强 · 企业回购买盘全面开闸',
    historicalBias: '11月—次年4月最强半年周期起点，感恩节周转入缩量窄幅偏暖',
    summary: '11月起共同基金税损抛压解除、Q3财报后企业回购全面重启，叠加年末业绩追赶（Performance Chasing）；下旬感恩节周主力提前离场、波动率收敛。',
    keyRisk: '感恩节黑五半日市成交极度萎缩，需结合假日消费高频数据核验零售板块成色。',
  },
  {
    month: 12,
    name: '十二月 · 税损收割尾声、圣诞主力休假与年末粉饰账面月',
    deskState: '上中旬最后冲刺 · 圣诞至元旦主力席位休假离场',
    historicalBias: '中旬个人税损抛压测试，圣诞后进入薄盘口粉饰账面与跨年5+2窗口',
    summary: '12月中旬个人账户完成年度税损收割及12月三巫日交割；平安夜起欧美主力交易会员进入圣诞—元旦休假，盘口变薄35%–50%，直至次年1月首个完整交易周（如1月4日）返场。',
    keyRisk: '圣诞—元旦期间缩量拉升或砸盘缺乏主力对手盘检验，真伪须待1月主力返场放量确认。',
  },
];

type SeasonalEventInput = {
  id: string;
  ruleId: string;
  title: string;
  subtitle: string;
  date: string;
  time?: string;
  importance: 3 | 4 | 5;
  source: EventSource;
  symbols: string[];
  description: string;
  duringStart?: string;
  duringEnd?: string;
  beforeDays?: number;
  afterDays?: number;
  beforeTitle?: string;
  duringTitle?: string;
  afterTitle?: string;
  beforeText: string;
  duringText: string;
  afterText: string;
  checks: [string[], string[], string[]];
};

export type SeasonalCalendarEvent = CalendarEvent & {
  updatedAt?: string;
  changeKind?: 'added' | 'updated';
  seasonalTag?: '主力返场' | '主力休假' | '回购窗口' | '季节特征';
};

function makeStage(start: string, end: string, title: string, description: string, checks: string[]): EventStage {
  return { start, end, title, description, checks };
}

function buildSeasonalEvent(spec: SeasonalEventInput): SeasonalCalendarEvent {
  const anchor = isTradingDay(spec.date) ? spec.date : nextTradingDay(spec.date, true);
  let duringStart = spec.duringStart ? (isTradingDay(spec.duringStart) ? spec.duringStart : nextTradingDay(spec.duringStart, true)) : anchor;
  let duringEnd = spec.duringEnd ? (isTradingDay(spec.duringEnd) ? spec.duringEnd : previousTradingDay(spec.duringEnd, true)) : anchor;
  if (duringStart > anchor) duringStart = anchor;
  if (duringEnd < anchor) duringEnd = anchor;

  const beforeEnd = previousTradingDay(duringStart, false);
  const beforeStart = addTradingDays(duringStart, -Math.max(1, spec.beforeDays ?? 2));
  const afterStart = nextTradingDay(duringEnd, false);
  const afterEnd = addTradingDays(duringEnd, Math.max(1, spec.afterDays ?? 3));

  const isNearTermRollout = anchor >= '2026-12-20' && anchor <= '2027-02-28';
  const seasonalTag: SeasonalCalendarEvent['seasonalTag'] =
    spec.ruleId === 'seasonal-desk-return'
      ? '主力返场'
      : spec.ruleId === 'seasonal-holiday-flow' || spec.ruleId === 'seasonal-summer-doldrums'
      ? '主力休假'
      : spec.ruleId.startsWith('seasonal-buyback')
      ? '回购窗口'
      : '季节特征';

  return {
    id: spec.id,
    ruleId: spec.ruleId,
    title: spec.title,
    subtitle: spec.subtitle,
    date: anchor,
    ...(spec.time ? { time: spec.time } : {}),
    category: 'institutional',
    impact: spec.importance >= 4 ? 'high' : 'medium',
    importance: spec.importance,
    certainty: 'calculated',
    source: spec.source,
    description: spec.description,
    symbols: spec.symbols,
    seasonalTag,
    ...(isNearTermRollout ? { updatedAt: RECENT_ADDED_AT, changeKind: 'added' as const } : {}),
    stages: {
      before: makeStage(
        beforeStart <= beforeEnd ? beforeStart : beforeEnd,
        beforeEnd,
        spec.beforeTitle || 'T−N · 季节窗口前基线记录',
        spec.beforeText,
        spec.checks[0]
      ),
      during: makeStage(
        duringStart,
        duringEnd,
        spec.duringTitle || 'T₀ · 季节性与主力特征核验',
        spec.duringText,
        spec.checks[1]
      ),
      after: makeStage(
        afterStart,
        afterEnd >= afterStart ? afterEnd : afterStart,
        spec.afterTitle || 'T+N · 量价持续性与失效检验',
        spec.afterText,
        spec.checks[2]
      ),
    },
  };
}

/**
 * Computes the New Year Institutional Desk Return date:
 * If the first trading day after Jan 1 falls on Thursday or Friday (a 1–2 day stub
 * bridge before the weekend, e.g., Friday 2026-01-02), primary Wall Street trading
 * desks return in full force on the first Monday trading session. Otherwise (e.g.,
 * Monday 2027-01-04 or Monday 2028-01-03), that session itself is the full return day.
 */
export function getNewYearDeskReturnDate(year: number): string {
  const firstSession = nextTradingDay(`${year}-01-01`, true);
  const wd = new Date(`${firstSession}T12:00:00Z`).getUTCDay();
  if (wd === 4 || wd === 5) {
    const offsetToMon = wd === 4 ? 4 : 3;
    return nextTradingDay(addCalendarDays(firstSession, offsetToMon), true);
  }
  return firstSession;
}

export function generateSeasonalityEvents(year: number): SeasonalCalendarEvent[] {
  if (year < 2024 || year > 2032) return [];
  const list: SeasonalCalendarEvent[] = [];

  const firstJanSession = nextTradingDay(`${year}-01-01`, true);
  const deskReturn = getNewYearDeskReturnDate(year);
  const fifthJanSession = addTradingDays(firstJanSession, 4);

  // 1. Jan: Institutional Desk Return from Holiday Vacation (e.g. 2027-01-04 Monday!)
  list.push(
    buildSeasonalEvent({
      id: `seasonal-newyear-desk-return-${year}`,
      ruleId: 'seasonal-desk-return',
      title: '华尔街主力交易会员放假回归 · 年度风险预算启用',
      subtitle: 'Institutional Desk Return · Annual Risk Budget Reset',
      date: deskReturn,
      time: '09:30',
      importance: 5,
      source: SEASONAL_SOURCES.nyseFlow,
      symbols: ['SPY', 'QQQ', 'IWM', 'RSP', 'TSLA', 'ANT', 'SPCX'],
      duringStart: firstJanSession,
      duringEnd: addTradingDays(deskReturn, 2),
      beforeDays: 2,
      afterDays: 3,
      description:
        '圣诞至元旦长假结束后的首个完整交易周开启，欧美公募/对冲基金经理（PM）、一级交易商做市会员与机构风控席位正式收假归位。全市场挂单深度与真实成交量从假日萎缩态恢复，全年风险预算（VaR/敞口额度）清零启用，401(k)/养老金年初配置资金入场；同时需观察上年高浮盈赢家股的“跨年递延止盈税盘”换手。',
      beforeText: '记录圣诞—元旦缩量期的指数点位、20日均量基准及上年涨幅最拥挤的领涨龙头名单。',
      duringText: '核对SPY/QQQ全日成交量是否恢复至20日均量上方，观察开盘前60分钟机构大单流向及上年领涨股 vs 超跌股的强弱切换。',
      afterText: '检验主力返场首周确认的方向是否具备量能延续性，淘汰圣诞假日期间的缩量假突破噪音。',
      checks: [
        ['记录节前最后一周缩量区间的成交量与盘口点差基线', '梳理上年涨幅最高（潜在跨年递延止盈税盘）与跌幅最深（税损回补候选）两组篮子'],
        ['核对主力返场日SPY/QQQ成交量是否回升至前20日均量1.0倍以上', '观察等权指数(RSP)与小盘(IWM)相对纳指(QQQ)是否出现年初广度扩散'],
        ['对照返场后3个交易日收盘价是否站稳节前区间', '失效边界：季节性主力返场只代表真实流动性回归，不预设必然普涨；若伴随放量下跌说明主力借年初流动性派发'],
      ],
    })
  );

  // 2. Jan: First Five Trading Days Positioning Window (e.g. 2027-01-08)
  list.push(
    buildSeasonalEvent({
      id: `seasonal-january-first-five-${year}`,
      ruleId: 'seasonal-jan-first5',
      title: '一月前五日主力建仓风向观察窗',
      subtitle: 'January First Five Days · Institutional Positioning',
      date: fifthJanSession,
      time: '16:00',
      importance: 4,
      source: SEASONAL_SOURCES.almanac,
      symbols: ['SPY', 'QQQ', 'IWM', 'RSP'],
      duringStart: firstJanSession,
      duringEnd: fifthJanSession,
      beforeDays: 2,
      afterDays: 3,
      description:
        '覆盖新年最初5个完整交易日的主力建仓检验窗口（常与开年首份美国非农就业报告交汇）。用于核查主力席位收假后的首周净流向、板块轮动主线与风险偏好定调。',
      beforeText: '确认新年首周宏观发布（ISM / 非农）时间表与主要宽基年初基准收盘价。',
      duringText: '跟踪新年第1至第5个交易日累计涨跌幅、量能放大倍数以及领涨一级行业是否具备基本面催化。',
      afterText: '结合1月中旬CPI与Q4财报季前瞻核验首周主线是否延续，不单凭5日涨跌推导全年收益。',
      checks: [
        ['锁定上年最后一个交易日收盘价作为开年5日累计收益基准', '检查同周非农就业与美联储官员讲话排期'],
        ['计算前5个交易日SPY/QQQ/IWM/RSP累计表现与市场上涨广度', '识别主力资金首周净流入最集中的前两大板块'],
        ['复核第6–10个交易日是否守住首周重心', '失效边界：统计相关性不等于因果律；若后续通胀或盈利指引超预期恶化，开年5日信号即失效'],
      ],
    })
  );

  // 3. Jan: Q4 Earnings Corporate Buyback Blackout Peak (2nd Monday of Jan, e.g. 2027-01-11)
  const q4Blackout = nextTradingDay(nthWeekday(year, 1, 1, 2), true);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-buyback-blackout-q4-${year}`,
      ruleId: 'seasonal-buyback-blackout',
      title: 'Q4年报前美股企业回购静默期峰值（被动买盘暂歇）',
      subtitle: 'Q4 Earnings Corporate Buyback Blackout Peak',
      date: q4Blackout,
      importance: 4,
      source: SEASONAL_SOURCES.buyback,
      symbols: ['SPY', 'QQQ', 'AAPL', 'MSFT', 'GOOGL', 'META', 'NVDA'],
      duringStart: q4Blackout,
      duringEnd: addTradingDays(q4Blackout, 9),
      beforeDays: 2,
      afterDays: 3,
      description:
        '标普500多数上市公司在年报/季报披露前约2–4周暂停自由裁量公开市场股票回购（仅保留预设10b5-1自动计划）。1月中旬至月底为年报静默覆盖率峰值，市场暂时缺少企业自身逢低承接买盘，指数对宏观利率与业绩预警敏感度上升。',
      beforeText: '梳理核心权重股财报披露日期，估算处于静默期的权重占比。',
      duringText: '留意盘中急跌时缺少企业回购托底带来的日内波动放大，避免在过热温度区追高。',
      afterText: '跟踪科技巨头财报披露后（2月上旬）回购窗口重新开启与新增回购授权规模。',
      checks: [
        ['核对重点持仓/观察标的财报日是否落在未来3周内', '检查指数当前温度是否处于75分以上高拥挤区'],
        ['观察盘中回调时的承接力度与尾盘VWAP修复速度', '记录财报披露中关于新一年股票回购授权金额的表述'],
        ['待过半权重股披露完毕后切换至回购解禁跟踪', '失效边界：各公司内控静默期长度不一，且预设10b5-1自动回购仍可执行，不代表回购买盘完全归零'],
      ],
    })
  );

  // 4. Jan: January Effect & Wash-Sale Tax-Loss Reversal Window (e.g. 2027-01-12)
  const janEffectAnchor = addTradingDays(deskReturn, 6);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-january-effect-${year}`,
      ruleId: 'seasonal-jan-effect',
      title: '一月效应与跨年税损回补轮动窗（中小盘 / 超跌股）',
      subtitle: 'January Effect & 30-Day Wash-Sale Reversal',
      date: janEffectAnchor,
      importance: 4,
      source: SEASONAL_SOURCES.irsTax,
      symbols: ['IWM', 'RSP', 'ARKK', 'XBI'],
      duringStart: deskReturn,
      duringEnd: addTradingDays(janEffectAnchor, 3),
      beforeDays: 2,
      afterDays: 3,
      description:
        '上年11–12月因税务亏损收割（Tax-Loss Harvesting）遭抛售的超跌股与中小盘股，在跨越IRS 30天洗售规则（IRC §1091）冷却期后，常在1月上中旬迎来机构回补与空头挤压测试（同期常叠加CES科技展与JPM医疗大会行业催化）。',
      beforeText: '筛选上年Q4跌幅居前但资产负债表健康的超跌标的及罗素2000(IWM)温度状态。',
      duringText: '核对IWM相对SPY/QQQ的5日超额收益与成交量比，区分真实机构回补与纯垃圾股逼空。',
      afterText: '1月下旬步入业绩验证期，检验超跌反弹标的是否具备盈利预期企稳支撑。',
      checks: [
        ['核对12月中旬税损抛售窗口距今是否已满或接近30个自然日', '检查美债10年期收益率是否平稳（高利率会压制小盘股弹性）'],
        ['对比IWM与SPY相对强弱及高空头仓位标的量价异动', '结合温度研究模块确认相关板块是否由“冰冻”转入“升温”'],
        ['复核反弹后进入财报季的留存率', '失效边界：若美债收益率急升或信贷利差走阔，小盘股一月效应极易提前夭折'],
      ],
    })
  );

  // 5. Feb: Q4 Earnings Done -> Corporate Buyback Window Re-Opens (2nd Monday of Feb)
  const q1BuybackOpen = nextTradingDay(nthWeekday(year, 2, 1, 2), true);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-buyback-reopen-q1-${year}`,
      ruleId: 'seasonal-buyback-reopen',
      title: '年报季过半 · 美股企业万亿回购窗口重新开闸',
      subtitle: 'Post-Earnings Corporate Buyback Window Re-Opens',
      date: q1BuybackOpen,
      importance: 4,
      source: SEASONAL_SOURCES.buyback,
      symbols: ['SPY', 'QQQ', 'AAPL', 'META', 'GOOGL', 'MSFT'],
      duringStart: q1BuybackOpen,
      duringEnd: addTradingDays(q1BuybackOpen, 5),
      beforeDays: 2,
      afterDays: 3,
      description:
        '随着标普500过半市值公司完成Q4年报披露，企业公开市场自由裁量股票回购陆续解除静默限制，重新为二级市场提供结构性逢低承接买盘。',
      beforeText: '汇总年报季中新宣布扩大股票回购授权的龙头公司名单。',
      duringText: '观察大盘科技股盘中急跌后的尾盘承接韧性与波动率收敛情况。',
      afterText: '结合2月月度期权交割日(OPEX)检验回购买盘能否抵消下旬季节性获利了结。',
      checks: [
        ['统计核心科技巨头10-K/8-K中最新剩余可用回购额度', '核对财报披露后满48小时解禁节点'],
        ['观察龙头股回调时的成交量萎缩与下影线承接特征', '对比高回购收益率篮子相对标普500的表现'],
        ['跟踪至3月中旬下一次静默期开启前', '失效边界：回购只提供逆向缓冲垫，无法扭转宏观衰退或估值泡沫破裂趋势'],
      ],
    })
  );

  // 6. Feb: Late-February Post-OpEx Seasonal Digestion (Monday after Feb 3rd Friday)
  const febOpex = previousTradingDay(nthWeekday(year, 2, 5, 3), true);
  const febPostOpex = nextTradingDay(febOpex, false);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-feb-post-opex-${year}`,
      ruleId: 'seasonal-feb-digestion',
      title: '二月期权交割后季节性降温与年初获利消化窗',
      subtitle: 'Late-February Post-OpEx Seasonal Digestion',
      date: febPostOpex,
      importance: 4,
      source: SEASONAL_SOURCES.almanac,
      symbols: ['SPY', 'QQQ', 'VIX'],
      duringStart: febPostOpex,
      duringEnd: addTradingDays(febPostOpex, 5),
      beforeDays: 2,
      afterDays: 3,
      description:
        '历史统计中2月下半月（2月OPEX及总统日长周末后）是美股上半年最典型的震荡消化窗口：年初机构配置高峰过去、年报催化出尽，叠加期权交割后正Gamma支撑减弱，高拥挤板块常迎波动率抬升与估值消化。',
      beforeText: '检查2月OPEX前市场环境温度与核心成长板块是否已处于78分以上过热状态。',
      duringText: '观察VIX指数与近端VIX9D是否抬头，防范过热高拥挤标的跌破20日均线。',
      afterText: '核验3月初机构新月度资金流入是否推动企稳。',
      checks: [
        ['核对环境温度与AI/半导体板块温度分位数', '观察2月OPEX当日看涨期权到期集中度'],
        ['监测VIX是否突破20点警戒线及标普500 20日均线支撑', '收紧过热区高Beta个股追涨敞口'],
        ['复核2月底至3月初机构调仓承接情况', '失效边界：若环境温度本已处于冰冻/低位，2月下旬不一定继续深跌'],
      ],
    })
  );

  // 7. Apr: Q1 Earnings Buyback Blackout Peak (1st Monday of April)
  const q1Blackout = nextTradingDay(nthWeekday(year, 4, 1, 1), true);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-buyback-blackout-q1-${year}`,
      ruleId: 'seasonal-buyback-blackout',
      title: 'Q1一季报前美股企业回购静默期峰值',
      subtitle: 'Q1 Earnings Corporate Buyback Blackout Peak',
      date: q1Blackout,
      importance: 4,
      source: SEASONAL_SOURCES.buyback,
      symbols: ['SPY', 'QQQ'],
      duringStart: q1Blackout,
      duringEnd: addTradingDays(q1Blackout, 8),
      beforeDays: 2,
      afterDays: 3,
      description: '4月上中旬进入Q1财报季前企业自由裁量回购静默高峰，且常与4月15日报税季流动性抽水期重叠。',
      beforeText: '核对银行股与科技龙头Q1财报揭幕日程。',
      duringText: '关注缺少企业回购缓冲叠加报税抽水期的盘面波动放大。',
      afterText: '跟踪4月下旬至5月初财报落地后的回购解禁节奏。',
      checks: [
        ['确认摩根大通等大型银行Q1财报揭幕日', '核对同周CPI与报税截止日重叠度'],
        ['观察指数回调时的买盘深度变化', '跟踪首批披露公司对Q2企业资本开支的指引'],
        ['核对财报后回购恢复情况', '失效边界：预设10b5-1计划仍按规则运行，个股需以公司政策为准'],
      ],
    })
  );

  // 8. Apr: April 15 US Tax Deadline Liquidity Drain (TGA Rebuild)
  const aprTaxAnchor = isTradingDay(`${year}-04-15`) ? `${year}-04-15` : nextTradingDay(`${year}-04-15`, true);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-april-tax-drain-${year}`,
      ruleId: 'seasonal-tax-drain',
      title: '四月美国报税季流动性抽水窗（TGA 吸纳银行准备金）',
      subtitle: 'April Tax Season Liquidity Drain · TGA Rebuild',
      date: aprTaxAnchor,
      importance: 4,
      source: SEASONAL_SOURCES.irsTax,
      symbols: ['SPY', 'QQQ', 'IWM', 'BTC'],
      duringStart: addTradingDays(aprTaxAnchor, -5),
      duringEnd: aprTaxAnchor,
      beforeDays: 2,
      afterDays: 4,
      description:
        '4月15日（遇周末/假日顺延）为美国个人所得税年度汇算与企业Q1预缴税截止日。居民与机构变现高浮盈资产或货币基金缴税，资金由商业银行准备金划入财政部TGA账户，报税日前一周高弹性资产常受流动性收紧测试；缴税落地后压制缓和。',
      beforeText: '读取FRED最新财政部一般账户(TGA)余额与SOFR隔夜融资利率基线。',
      duringText: '观察报税截止前5个交易日高浮盈股票与加密高弹性资产的变现抛压及隔夜资金利率波动。',
      afterText: '核验4月15日缴税高峰过后风险资产流动性与承接是否快速修复。',
      checks: [
        ['核对上年美股整体资本利得规模（大涨次年的4月报税卖压通常更显著）', '记录FRED TGA账户余额基线'],
        ['跟踪报税周高Beta科技股与BTC的同步流动性反应', '检查货币市场利率是否出现季中紧俏'],
        ['观察缴税截止后3–5个交易日TGA入库峰值与风险偏好修复', '失效边界：若联储同期释放流动性或财政部净支出对冲，报税抽水效应会被显著稀释'],
      ],
    })
  );

  // 9. May: Post-Q1 Buyback Re-Open & May-Oct Half-Year Regime Transition (1st Monday of May)
  const mayShift = nextTradingDay(nthWeekday(year, 5, 1, 1), true);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-buyback-reopen-q2-${year}`,
      ruleId: 'seasonal-buyback-reopen',
      title: 'Q1财报过半回购重启 & 五月半年度季节性切换窗',
      subtitle: 'Q2 Buyback Re-Open & May–October Regime Transition',
      date: mayShift,
      importance: 3,
      source: SEASONAL_SOURCES.almanac,
      symbols: ['SPY', 'QQQ', 'RSP'],
      duringStart: mayShift,
      duringEnd: addTradingDays(mayShift, 4),
      beforeDays: 2,
      afterDays: 3,
      description:
        '5月初Q1财报过半推动企业回购买盘回归，同时市场进入传统5–10月半年度风险偏好检验期（“Sell in May”统计窗口）：年初配置资金高峰告一段落，资金审美通常更侧重盈利兑现与资产质量。',
      beforeText: '复盘11月—4月冬季半年周期涨幅与当前市场整体估值/温度水平。',
      duringText: '观察资金是否从纯题材高弹性股向高自由现金流龙头或防御板块轮动。',
      afterText: '结合产业资本开支周期（如AI算力周期）验证夏季行情分化特征，绝不机械做空。',
      checks: [
        ['核对Q1财报季整体盈利超预期比例与新增回购规模', '检查环境温度是否处于高位钝化'],
        ['比较盈利上修龙头与无盈利高Beta小盘股的相对强弱', '观察成交量中枢在5月的变化'],
        ['按月跟踪5–10月行业广度指标', '失效边界：“Sell in May”仅为百年均值统计，在盈利扩张与产业革命年份5–8月常录得显著正收益'],
      ],
    })
  );

  // 10. Late May / Early Jun: Post-Memorial Day North American Summer Trading Kickoff
  const memorialDay = (() => {
    const lastMay = new Date(Date.UTC(year, 5, 0, 12));
    const offset = (lastMay.getUTCDay() - 1 + 7) % 7;
    return new Date(lastMay.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
  })();
  const summerKickoff = nextTradingDay(memorialDay, false);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-memorial-summer-kickoff-${year}`,
      ruleId: 'seasonal-summer-flow',
      title: '阵亡将士纪念日后北美夏季交易季开启（席位轮休制）',
      subtitle: 'Post-Memorial Day Summer Trading Desk Schedule',
      date: summerKickoff,
      importance: 3,
      source: SEASONAL_SOURCES.nyseFlow,
      symbols: ['SPY', 'QQQ', 'VIX'],
      beforeDays: 2,
      afterDays: 3,
      description:
        '阵亡将士纪念日（Memorial Day）长周末后，华尔街正式开启至9月劳动节前的北美夏季轮休节奏：周五午后盘口流动性习惯性提前衰减，非事件驱动日的单边趋势持续性下降。',
      beforeText: '核对6月FOMC与季度三巫日之前宏观真空期的隐含波动率水平。',
      duringText: '观察周中与周五午后14:00 ET后的成交量衰减幅度，避免在缩量午盘追逐突破。',
      afterText: '建立夏季成交量基准，用于对比6月下旬指数重构放量。',
      checks: [
        ['记录5月常规交易日平均成交量作为入夏前基准', '检查6月上旬宏观事件密度'],
        ['观察周五午后盘口价差与量能衰减特征', '优先围绕明确财报/监管催化节点布局'],
        ['复核夏季首周市场广度与VIX中枢', '失效边界：突发宏观或地缘事件会立即打破夏季平淡交投'],
      ],
    })
  );

  // 11. Jul: Q2 Earnings Buyback Blackout Peak (2nd Monday of July)
  const q2Blackout = nextTradingDay(nthWeekday(year, 7, 1, 2), true);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-buyback-blackout-q2-${year}`,
      ruleId: 'seasonal-buyback-blackout',
      title: 'Q2中报前美股企业回购静默期峰值',
      subtitle: 'Q2 Earnings Corporate Buyback Blackout Peak',
      date: q2Blackout,
      importance: 4,
      source: SEASONAL_SOURCES.buyback,
      symbols: ['SPY', 'QQQ', 'NVDA', 'AAPL', 'MSFT', 'TSLA'],
      duringStart: q2Blackout,
      duringEnd: addTradingDays(q2Blackout, 9),
      beforeDays: 2,
      afterDays: 3,
      description:
        '7月上旬下半年开局配置脉冲过后，7月中旬进入美股Q2中报前企业回购静默期峰值。若7月上半月科技股已连续拉升进入过热区，静默期内业绩稍有瑕疵极易引发获利回吐。',
      beforeText: '检查7月上半月纳指100累计涨幅与重点科技股温度是否已达80分过热阈值。',
      duringText: '在中报密集披露且缺少企业回购托底阶段，严守“过热区防利好兑现”风控纪律。',
      afterText: '跟踪8月上旬财报落地后回购买盘恢复与盛夏清淡流动性衔接。',
      checks: [
        ['核对核心科技股温度分值与Q2业绩市场预期高度', '确认各龙头财报发布日'],
        ['观察首批披露科技股的次日跳空缺口与承接结构', '防范高拥挤板块同步去杠杆'],
        ['记录中报后新增回购指引', '失效边界：若中报前板块本处于低温冰冻区，超预期业绩反而易触发空头回补'],
      ],
    })
  );

  // 12. Aug: August Institutional Vacation Trough & Thin-Book Volatility (3rd Monday of Aug)
  const augDoldrums = nextTradingDay(nthWeekday(year, 8, 1, 3), true);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-august-doldrums-${year}`,
      ruleId: 'seasonal-summer-doldrums',
      title: '八月盛夏主力休假低谷 · 薄盘口波动率放大窗',
      subtitle: 'August Institutional Vacation Trough & Thin-Book Risk',
      date: augDoldrums,
      importance: 4,
      source: SEASONAL_SOURCES.nyseFlow,
      symbols: ['SPY', 'QQQ', 'VIX'],
      duringStart: augDoldrums,
      duringEnd: addTradingDays(augDoldrums, 9),
      beforeDays: 2,
      afterDays: 3,
      description:
        '8月下半月为欧美资深基金经理与做市商全年休假最高峰（Hamptons / 欧洲夏休），全市场现货成交量与盘口深度跌至全年低谷（仅次于圣诞周），且常与杰克逊霍尔（Jackson Hole）全球央行年会交汇，薄盘口极易放大宏观冲击与VIX脉冲。',
      beforeText: '核对Jackson Hole央行年会日程及当前VIX期限结构（VIX9D / VIX比值）。',
      duringText: '监测缩量环境下指数点差与日内波动率放大情况，警惕薄盘口下的闪跌或假突破。',
      afterText: '等待9月劳动节后华尔街主力交易会员全面返场确认秋季真实方向。',
      checks: [
        ['对比8月中旬SPY/QQQ成交量相对全年均值的萎缩比例', '核对Jackson Hole美联储主席讲话日期'],
        ['监控VIX9D/VIX比值是否突破1.10短端恐慌阈值', '降低杠杆ETF与短到期期权在薄盘口期的暴露'],
        ['衔接9月劳动节后主力返场首周量能变化', '失效边界：流动性清淡意味着“双向易放大”，既可能无波澜阴涨也可能急跌，不预判单向走势'],
      ],
    })
  );

  // 13. Sep: Post-Labor Day Institutional Desk Return & Autumn Reallocation (Tuesday after Labor Day)
  const laborDay = nthWeekday(year, 9, 1, 1);
  const postLaborReturn = nextTradingDay(laborDay, false);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-post-laborday-return-${year}`,
      ruleId: 'seasonal-desk-return',
      title: '劳动节后华尔街主力全面收假返场 & 秋季调仓启动',
      subtitle: 'Post-Labor Day Institutional Desk Return & Autumn IC Review',
      date: postLaborReturn,
      time: '09:30',
      importance: 5,
      source: SEASONAL_SOURCES.nyseFlow,
      symbols: ['SPY', 'QQQ', 'IWM', 'TLT', 'LQD'],
      duringStart: postLaborReturn,
      duringEnd: addTradingDays(postLaborReturn, 3),
      beforeDays: 2,
      afterDays: 4,
      description:
        '与1月初新年主力返场并列为华尔街全年两大主力席位集体收假归位日！夏休结束，机构交易台恢复满员编制并召开秋季投委会（IC）调整年末冲刺仓位；同时伴随美国投资级企业债秋季集中发行洪峰（抽离二级市场资金）与9月季节性波动抬升。',
      beforeText: '记录8月夏休缩量期涨幅、美债收益率位置及9月FOMC议息前市场预期。',
      duringText: '核对劳动节后首周现货成交量跳升幅度、企业债一级发行规模及机构重仓股换手方向。',
      afterText: '跟踪主力返场调仓与9月中旬企业缴税/三巫日的联动效应。',
      checks: [
        ['记录夏休最后一周成交量与机构拥挤仓位清单', '检查9月FOMC与8月非农/CPI日程间距'],
        ['核对返场日SPY/QQQ成交量恢复强度与长端美债(TLT)对企业债发行的反应', '观察机构对年内落后板块的砍仓或补涨调仓'],
        ['衔接9月下旬三巫日后季节性风险窗口', '失效边界：主力返场必然带来成交量与波动中枢回升，但指数方向取决于当时货币政策与盈利趋势'],
      ],
    })
  );

  // 14. Late Sep: Post-September Triple Witching Seasonal Vulnerability Window (2 weeks)
  const sepWitching = previousTradingDay(nthWeekday(year, 9, 5, 3), true);
  const lateSepStart = nextTradingDay(sepWitching, false);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-late-sep-weakness-${year}`,
      ruleId: 'seasonal-sep-weakness',
      title: '九月下旬三巫日后季节性脆弱窗（全年统计最弱双周）',
      subtitle: 'Late-September Post-Witching Seasonal Vulnerability',
      date: lateSepStart,
      importance: 4,
      source: SEASONAL_SOURCES.almanac,
      symbols: ['SPY', 'QQQ', 'IWM', 'VIX'],
      duringStart: lateSepStart,
      duringEnd: addTradingDays(lateSepStart, 8),
      beforeDays: 2,
      afterDays: 3,
      description:
        '标普500百年历史统计中平均回撤最显著的双周窗口：9月季度三巫日期权对冲盘到期、9/15企业预缴税刚抽离准备金、Q3财报前企业回购陆续转入静默期，且共同基金开始为10月31日税务结算期预清理亏损头寸。',
      beforeText: '核对9月三巫日到期Gamma结构与当前VIX水平。',
      duringText: '严控追高冲动，重点观察优质核心标的若随季节性错杀进入低温“冰冻区”的右侧布局准备机会。',
      afterText: '进入10月核对恐慌情绪释放程度，为11月最强半年周期储备观察名单。',
      checks: [
        ['检查环境温度与风险闸门状态', '梳理共同基金年内浮亏较重、易遭季末/财年末清理的弱势股以规避飞刀'],
        ['跟踪三巫日后指数是否跌破20日均线及VIX脉冲高度', '记录基本面稳健但随大盘降温至35分以下的优质标的'],
        ['复核9月末养老金季末再平衡是否有逆向托底买盘', '失效边界：当市场已在8–9月上中旬提前深度回调至冰冻区时，9月下旬反而可能提前见底'],
      ],
    })
  );

  // 15. Oct: Q3 Earnings Buyback Blackout Peak (2nd Monday of Oct)
  const q3Blackout = nextTradingDay(nthWeekday(year, 10, 1, 2), true);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-buyback-blackout-q3-${year}`,
      ruleId: 'seasonal-buyback-blackout',
      title: 'Q3三季报前企业回购静默期峰值 & 基金税损冲刺',
      subtitle: 'Q3 Buyback Blackout Peak & Mutual Fund Tax-Loss Finale',
      date: q3Blackout,
      importance: 4,
      source: SEASONAL_SOURCES.buyback,
      symbols: ['SPY', 'QQQ', 'IWM'],
      duringStart: q3Blackout,
      duringEnd: addTradingDays(q3Blackout, 9),
      beforeDays: 2,
      afterDays: 3,
      description:
        '10月中下旬同时处于Q3财报前企业回购静默峰值与共同基金10月31日税务年度截止前的最后税损清理窗口，往往构成秋季洗盘的最后压力测试；一旦科技巨头Q3财报落地即迎来11月流动性拐点。',
      beforeText: '标记核心科技股Q3财报集中披露周及10月31日共同基金税务截止点。',
      duringText: '区分年内弱势股的机械税损抛盘与基本面恶化抛盘，关注低温区“利空不跌”信号。',
      afterText: '衔接11月首个交易日回购全面解禁与机构新财年资金入场。',
      checks: [
        ['核对科技七巨头Q3财报具体排期', '识别温度低于30分但盈利预期稳定的被错杀资产'],
        ['观察财报周盘面波动率见顶回落（IV Crush）迹象', '避免在10月下旬制度性税损卖压尾声恐慌割肉'],
        ['跟踪11月初回购买盘回归强度', '失效边界：若宏观经济步入实质衰退，10月季节性低点不构成自动支撑'],
      ],
    })
  );

  // 16. Nov: November Institutional New Fiscal Year & Buyback Floodgate (1st trading day of Nov)
  const novFirst = nextTradingDay(`${year}-11-01`, true);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-november-inflow-turn-${year}`,
      ruleId: 'seasonal-nov-turn',
      title: '十一月机构新财年开启 · 回购解禁与最强半年周期起点',
      subtitle: 'November Institutional Inflow & Corporate Buyback Floodgate',
      date: novFirst,
      time: '09:30',
      importance: 5,
      source: SEASONAL_SOURCES.almanac,
      symbols: ['SPY', 'QQQ', 'IWM', 'SOXX', 'TSLA', 'ANT', 'SPCX'],
      duringStart: novFirst,
      duringEnd: addTradingDays(novFirst, 4),
      beforeDays: 2,
      afterDays: 5,
      description:
        '10月31日共同基金税务统计期正式收官（制度性税损抛压解除），同时Q3核心科技财报集中落地后万亿级企业股票回购买盘全面开闸，叠加基金经理年末业绩冲刺（Performance Chasing），开启美股历史统计胜率最高的11月—次年4月黄金半年周期。',
      beforeText: '汇总Q3财报季后基本面最强、新批回购额度最大的核心领涨候选池。',
      duringText: '观察11月首周机构新财年建仓放量信号、市场上涨广度跳升与高管现金增持(Code P)共振。',
      afterText: '跟踪11月中旬趋势延续性，留意跑输基准的基金被迫追涨（FOMO）带来的动量强化。',
      checks: [
        ['核对10月末市场环境温度是否已完成降温洗盘', '整理Q3业绩超预期且走出回购静默期的龙头名单'],
        ['验证11月首周SPY/QQQ/SOXX是否放量站上20日均线', '监控等权指数RSP与罗素2000广度同步扩张'],
        ['跟踪至感恩节前的动量持续性', '失效边界：若联储处于激进加息冲击或信贷危机窗口，季节性顺风会被宏观逆风覆盖'],
      ],
    })
  );

  // 17. Nov: Thanksgiving Holiday Desk Exodus & Low-Vol Drift (Wednesday before Thanksgiving)
  const thanksgiving = nthWeekday(year, 11, 4, 4);
  const preThanksgiving = previousTradingDay(thanksgiving, false);
  const blackFriday = nextTradingDay(thanksgiving, false);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-thanksgiving-drift-${year}`,
      ruleId: 'seasonal-holiday-flow',
      title: '感恩节长周末主力提前离场 · 缩量降波与黑五消费验证窗',
      subtitle: 'Thanksgiving Desk Exodus & Black Friday Retail Check',
      date: preThanksgiving,
      importance: 3,
      source: SEASONAL_SOURCES.nyseFlow,
      symbols: ['SPY', 'QQQ', 'XRT', 'AMZN', 'VIX'],
      duringStart: preThanksgiving,
      duringEnd: blackFriday,
      beforeDays: 2,
      afterDays: 2,
      description:
        '感恩节周三午后起华尔街机构主力提前离场休假，周四休市、周五（黑五）13:00 ET提前收盘且成交量常不足常态40%；长周末日历效应常压低隐含波动率（VIX Crush），随后转入黑五/网一（Cyber Monday）美国假日消费实绩验证。',
      beforeText: '核对黑五13:00 ET提前收盘规则与短期期权时间价值衰减节奏。',
      duringText: '观察周三午后与周五半日市的极低量窄幅运行特征，不把半日市尾盘异动过度外推。',
      afterText: '次周周一（网一）复核线上线下假日消费高频数据与主力返场成交量恢复情况。',
      checks: [
        ['确认周五股票13:00 ET提前收市安排', '记录消费零售ETF(XRT)与电商龙头节前温度'],
        ['观察长周末前VIX隐含波动率回落幅度', '避免在黑五薄盘口下使用大额市价单'],
        ['核对Adobe/NRF等公布的黑五与网一消费增速实绩', '失效边界：假日清淡期若突发海外宏观黑天鹅（如2021年黑五疫情冲击），薄盘口反而会放大跌幅'],
      ],
    })
  );

  // 18. Late Dec: Christmas-to-New-Year Institutional Vacation · Thin Liquidity & Window Dressing
  // (e.g. anchored right on first post-Christmas trading day 2026-12-28, spanning Dec 24 .. Dec 31!)
  const dec24Session = previousTradingDay(`${year}-12-24`, true);
  const postXmasSession = nextTradingDay(`${year}-12-26`, true);
  const finalDecSession = previousTradingDay(`${year}-12-31`, true);
  list.push(
    buildSeasonalEvent({
      id: `seasonal-xmas-yearend-thin-${year}`,
      ruleId: 'seasonal-holiday-flow',
      title: '圣诞—元旦主力休假 · 清淡流动性与年末粉饰账面窗',
      subtitle: 'Holiday Desk Vacation · Thin Liquidity & Window Dressing',
      date: postXmasSession <= finalDecSession ? postXmasSession : finalDecSession,
      importance: 4,
      source: SEASONAL_SOURCES.nyseFlow,
      symbols: ['SPY', 'QQQ', 'IWM', 'TLT', 'TSLA', 'ANT', 'SPCX'],
      duringStart: dec24Session,
      duringEnd: finalDecSession,
      beforeDays: 2,
      afterDays: 2,
      description:
        '平安夜起至12月31日，华尔街核心基金经理（PM）与一级做市商主力交易会员集中进入圣诞—新年连休（直至次年1月首个完整交易周正式返场，如2027年1月4日）。全市场成交量与盘口挂单深度通常萎缩35%–50%；机构年末持仓披露前存在“粉饰账面（Window Dressing，保留年内强势赢家、清理刺眼输家）”倾向，但极薄盘口下小额资金或0DTE期权极易制造日内假突破或急跌，量价真伪须待元旦后主力返场确认。',
      beforeText: '记录圣诞前最后完整交易周的20日均量与核心观察标的收盘锚点。',
      duringText: '核对成交量萎缩比例（通常低于均量60%）、关注年末养老金股债再平衡与粉饰账面效应，严防薄盘口追涨杀跌。',
      afterText: '紧盯元旦后主力交易会员返场日（如1月4日）成交量恢复后的真实方向选择！',
      checks: [
        ['记录12月中旬主力在场时的成交量中枢与关键支撑阻力位', '核对同周养老金年末股债再平衡与跨年5+2观察窗口'],
        ['对比每日实际成交量与20日均量比值（识别无量虚拉或无量阴跌）', '留意年内领涨龙头年末粉饰护盘 vs 次年1月初跨年递延止盈税盘的潜在反差'],
        ['在次年1月主力返场日（如2027-01-04）检验节日期间走势是否被放量推翻或确认', '失效边界：清淡流动性不等于必然安静上涨（Santa Rally非保证）；无主力对手盘的突破信号置信度低'],
      ],
    })
  );

  return list.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || a.id.localeCompare(b.id));
}

export interface ActiveSeasonalContext {
  today: string;
  monthProfile: MonthSeasonalityProfile;
  viewedMonthProfile: MonthSeasonalityProfile;
  activeRegime: SeasonalCalendarEvent | null;
  nextDeskMilestone: SeasonalCalendarEvent | null;
  daysToNextMilestone: number | null;
  upcomingMilestones: SeasonalCalendarEvent[];
}

export function getSeasonalContext(today: string, viewedMonth?: string): ActiveSeasonalContext {
  const safeToday = /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : '2026-12-28';
  const year = Number(safeToday.slice(0, 4));
  const todayMonthNum = Number(safeToday.slice(5, 7));
  const viewedMonthNum =
    viewedMonth && /^\d{4}-\d{2}/.test(viewedMonth) ? Number(viewedMonth.slice(5, 7)) : todayMonthNum;

  const monthProfile =
    MONTH_SEASONALITY_PROFILES.find(m => m.month === todayMonthNum) || MONTH_SEASONALITY_PROFILES[11];
  const viewedMonthProfile =
    MONTH_SEASONALITY_PROFILES.find(m => m.month === viewedMonthNum) || monthProfile;

  const pool = [year - 1, year, year + 1].flatMap(generateSeasonalityEvents);
  const activeRegime =
    pool.find(ev => safeToday >= ev.stages.during.start && safeToday <= ev.stages.during.end) ||
    pool.filter(ev => ev.date <= safeToday).at(-1) ||
    null;

  const upcomingMilestones = pool.filter(ev => ev.date > safeToday).slice(0, 5);
  const nextDeskMilestone = upcomingMilestones[0] || null;
  const daysToNextMilestone = nextDeskMilestone ? tradingDayDistance(safeToday, nextDeskMilestone.date) : null;

  return {
    today: safeToday,
    monthProfile,
    viewedMonthProfile,
    activeRegime,
    nextDeskMilestone,
    daysToNextMilestone,
    upcomingMilestones,
  };
}
