import type { CalendarEvent, EventCategory, EventImpact, EventSource } from '../types';
import { addTradingDays, nextTradingDay, previousTradingDay } from './calendar';

/** A dated, deliberately bounded snapshot. Missing schedules are not extrapolated. */
const VERIFIED_AT = '2026-11-01';
const source = (name: string, url: string): EventSource => ({ name, url, verifiedAt: VERIFIED_AT });
const SOURCES = {
  bea: source('BEA 官方发布日程', 'https://www.bea.gov/news/schedule'),
  ppi: source('BLS PPI 官方发布日程', 'https://www.bls.gov/schedule/news_release/ppi.htm'),
  retail: source('Census 零售销售官方发布日程', 'https://www.census.gov/retail/release_schedule.html'),
  ism: source('ISM 官方 PMI 发布日程', 'https://www.ismworld.org/supply-management-news-and-reports/reports/rob-report-calendar'),
  fedNovember: source('Federal Reserve 2026年11月官方月历', 'https://www.federalreserve.gov/newsevents/2026-november.htm'),
  fedDecember: source('Federal Reserve 2026年12月官方月历', 'https://www.federalreserve.gov/newsevents/2026-december.htm'),
  msci: source('MSCI 2026-08-12 未来八次定期审议日程', 'https://www.msci.com/eqb/pressreleases/archive/ir_dates.pdf'),
  nyse: source('NYSE 2026–2028 假期与交易时段', 'https://www.nyse.com/trade/hours-calendars'),
};

type Definition = {
  id: string; name: string; coverage: string; importance: EventImpact; source: EventSource;
  category?: EventCategory; description: string; checks: [string[], string[], string[]];
  lead?: number; lag?: number; symbols?: string[];
};

const DEFINITIONS: Definition[] = [
  {
    id: 'periodic-gdp', name: 'GDP 与企业利润', coverage: '2026年11–12月；2027待官方日程', importance: 'high', source: SOURCES.bea,
    description: 'BEA 第三季度 GDP 修订与企业利润发布。修订值并非新的季度初值；观察增长构成、前值修订与利率反应。',
    checks: [
      ['记录市场预期、上一估计与本次估计轮次', '区分实际消费、私人最终需求、库存和净出口贡献'],
      ['对照 GDP 修订幅度、企业利润及2年/10年美债收益率', '若库存或净出口主导变化，不把总量直接视为内需变化'],
      ['复核收益率与股指反应是否延续', '失效边界：日程改期或统计修订后重新核对；单次 GDP 不确认市场方向'],
    ],
  },
  {
    id: 'periodic-pce', name: 'PCE 通胀 / 收入与支出', coverage: '2026年11–12月；2027待官方日程', importance: 'high', source: SOURCES.bea,
    description: '个人收入与支出报告包含整体和核心 PCE 价格指数。区分月环比、同比、前值修订和实际消费，不把 PPI/CPI 直接当作最终 PCE。',
    checks: [
      ['登记核心 PCE 月环比预期和前值修订口径', '核对个人收入、实际消费与储蓄率的比较基准'],
      ['同时观察核心月环比、同比、实际支出及2年美债收益率', '检查价格变化与消费量变化是否一致'],
      ['复核前值修订和利率预期反应', '失效边界：分项估算与最终 PCE 不同；缺少发布原文时不归因为确定的政策转向'],
    ],
  },
  {
    id: 'periodic-ppi', name: 'PPI 生产者物价', coverage: '2026年11月–2027年12月', importance: 'high', source: SOURCES.ppi,
    description: 'BLS 最终需求 PPI 发布。它与消费端通胀口径不同；医疗等相关分项可用于研究 PCE，但不等同于 PCE 已确认读数。',
    checks: [
      ['记录最终需求、核心口径及月环比预期', '检查与同周 CPI / PCE 日程是否叠加'],
      ['核对服务、商品与贸易服务分项及前值修订', '观察2年美债收益率、美元与股指的同步反应'],
      ['将相关分项与之后的 BEA PCE 原文核对', '失效边界：口径或权重不同；不得由单个 PPI 分项确认 PCE 或资产方向'],
    ],
  },
  {
    id: 'periodic-retail', name: '零售销售初值', coverage: '2026年11月–2027年12月', importance: 'high', source: SOURCES.retail,
    description: 'Census 零售与餐饮销售先行估计，属于名义金额且不覆盖全部服务消费。重点观察总量、控制组、修订与价格因素。',
    checks: [
      ['登记总量、剔除汽车及控制组的预期', '检查前月修订、汽油价格和节假日影响'],
      ['对照控制组与前值修订，观察消费类股相对强弱', '区分名义销售增长与实际消费增长'],
      ['与实际 PCE、公司财报交叉核对', '失效边界：零售销售不是全体消费；单次汽车或汽油波动不能代表总需求'],
    ],
  },
  {
    id: 'periodic-ism-manufacturing', name: 'ISM 制造业 PMI', coverage: '2026年11–12月；2027待官方日程', importance: 'medium', source: SOURCES.ism,
    description: '制造业调查的扩散指数，10:00 美东发布。观察新订单、就业、支付价格与供货时间；50是调查扩张/收缩分界，不能直接当作 GDP 增长率。',
    checks: [
      ['记录总指数、新订单、就业和价格分项预期', '核对官方排期；不能只按第一个交易日推算'],
      ['比较新订单与库存、支付价格与供货时间', '观察工业类股、收益率与美元反应'],
      ['与硬数据及服务业 PMI 对照', '失效边界：调查样本与实际产出不同；供货放缓也可能来自供应冲击'],
    ],
  },
  {
    id: 'periodic-ism-services', name: 'ISM 服务业 PMI', coverage: '2026年11–12月；2027待官方日程', importance: 'high', source: SOURCES.ism,
    description: '服务业调查的扩散指数，10:00 美东发布。观察商业活动、新订单、就业及支付价格，避免把单月调查直接解读为整个经济的确定方向。',
    checks: [
      ['登记总指数、新订单、就业和支付价格预期', '核对与非农、FOMC等同周事件的先后顺序'],
      ['比较活动与订单、就业与价格的组合', '观察2年美债收益率和股指对同一报告是否同向反应'],
      ['与非农、PCE及企业经营数据交叉核对', '失效边界：抽样调查可能波动；单次越过50不确认经济或市场拐点'],
    ],
  },
  {
    id: 'periodic-fomc-minutes', name: 'FOMC 会议纪要', coverage: '2026-11-18、12-30 官方月历确认', importance: 'high', source: SOURCES.fedNovember,
    description: '会议纪要对应此前的决策会议，反映当时讨论。日期逐项取自 Fed 官方月历，不用“决议后21天”推算成已确认日程。',
    checks: [
      ['对照对应会议声明、记者会及会后新增数据', '记录资产购买、准备金与政策分歧的待核实问题'],
      ['核对纪要新增信息及其对应的会议日期', '观察短端收益率、美元和波动率反应'],
      ['辨别纪要观点是否已被会后数据或官员讲话更新', '失效边界：历史会议讨论不等于当前承诺；原文未出现的政策路径不得补写'],
    ],
  },
  {
    id: 'periodic-msci-review', name: 'MSCI 定期审议：公告 / 生效', coverage: '2026年11月审议至2028年8月审议', importance: 'high', source: SOURCES.msci, category: 'institutional', lead: 5, lag: 2,
    description: '官方日程区分审议公告与指数生效。实际纳入、剔除、权重和跟踪资金需以公告及产品规则确认，日历本身不提供成分变更预测。',
    symbols: ['ACWI', 'URTH', 'EFA', 'EEM'],
    checks: [
      ['核对官方公告的纳入、剔除及权重变化，未公布前标记待确认', '区分正式生效日与前一交易日的收盘执行观察，不预设所有产品同时调仓'],
      ['公告日保存成分调整原文；生效日核对指数文件和ETF持仓', '对实际涉及标的观察成交量、收盘竞价占比及跟踪误差'],
      ['复核生效后的成交量与相对表现是否恢复', '失效边界：MSCI可调整日期；成分、权重或产品不匹配时不推定被动资金方向和规模'],
    ],
  },
  {
    id: 'periodic-early-close', name: 'NYSE 提前收盘 / 流动性观察', coverage: 'NYSE 已发布2026–2028实际日期', importance: 'medium', source: SOURCES.nyse, category: 'institutional', lead: 2, lag: 1,
    description: 'NYSE 股票核心交易时段于13:00美东提前结束；合资格期权可至13:15，其他交易场所和产品须另核。日期与股票收盘时刻为官方事实，流动性变化只作观察假设。',
    checks: [
      ['核对股票、期权、期货及经纪商各自时段', '登记相同盘中时刻的成交量与买卖价差比较基准'],
      ['在13:00前核对股票核心时段截止；不沿用常规16:00', '观察价差、盘口深度与相同时刻成交量，短交易日不直接比较全日量'],
      ['下一完整交易日复核价差与深度是否恢复', '失效边界：提前收盘不保证上涨、下跌或低成交量；产品时段不同须独立确认'],
    ],
  },
  {
    id: 'periodic-beige-book', name: '美联储褐皮书', coverage: '2026-11-25 官方月历确认', importance: 'medium', source: SOURCES.fedNovember,
    description: '地区经济访谈的定性汇总，用于观察需求、就业、价格和信贷条件的变化；它不是 FOMC 投票结果，也不是定量全国统计。',
    checks: [
      ['记录上一期各地区关于需求、用工与价格的措辞', '核对数据收集时段与最新硬数据的时间差'],
      ['比较需求、就业和定价能力的地区分布与变化', '将原文引述与市场反应分别记录'],
      ['与后续就业、消费与信贷数据交叉核对', '失效边界：定性样本不代表全国增速或政策承诺；单一地区案例不可外推全体'],
    ],
  },
  {
    id: 'periodic-fed-credit', name: '美联储信贷 / 融资调查', coverage: '2026-11-02 SLOOS；12-17 SCOOS', importance: 'medium', source: SOURCES.fedNovember,
    description: 'SLOOS观察银行贷款标准与需求；SCOOS观察交易商融资条款。两者调查对象不同，不等同于实时资金流或直接观察到的机构头寸。',
    checks: [
      ['标记本次是银行贷款调查SLOOS还是交易商融资调查SCOOS', '保留上期贷款/融资条款、需求与调查参考区间'],
      ['分别核对供给标准与需求变化，避免只看总体措辞', '与信用利差、融资利率及金融板块反应对照'],
      ['跟踪后续贷款、违约与融资市场数据是否确认', '失效边界：调查有滞后，标准收紧并非实时去杠杆证据；不得混用SLOOS与SCOOS样本'],
    ],
  },
];

export const PERIODIC_GROUPS = DEFINITIONS.map(({ id, name, coverage, importance, source: itemSource }) => ({ id, name, coverage, importance, source: itemSource }));

export const PERIODIC_COVERAGE = {
  verifiedAt: VERIFIED_AT,
  added: PERIODIC_GROUPS.map(group => group.name),
  confirmed2027: ['PPI 12次', '零售销售初值12次', 'MSCI四次审议的公告与生效', '感恩节次日13:00股票提前收盘'],
  gaps: [
    'BEA GDP/PCE、ISM与Fed后续月历：只录已核实日程，未公布年份不补算为官方事件。',
    '美债拍卖公告/拍卖/结算：待接入逐笔官方公告；QRA不代表每笔拍卖日程。',
    '公司财报、分红、回购限制：需公司IR或申报原文；不存在本系统已确认的全市场统一回购静默期。',
    '国债期货移仓、季度末融资和机构预布局：需成交/OI、SOFR、资金与竞价证据，不设固定必然方向。',
  ],
  note: '官方标签确认日程，不确认未来市场影响。前后观察窗口为系统配置；重要度是研究排序，非收益概率。',
};

type DatedRelease = { id: string; date: string; subtitle: string; time?: string; title?: string; source?: EventSource };

const RELEASES: DatedRelease[] = [
  { id: 'periodic-gdp', date: '2026-11-25', subtitle: '2026 Q3 · 第二次估计与企业利润', time: '08:30' },
  { id: 'periodic-gdp', date: '2026-12-23', subtitle: '2026 Q3 · 第三次估计与企业利润', time: '08:30' },
  { id: 'periodic-pce', date: '2026-11-25', subtitle: '2026年10月收入、消费与PCE价格指数', time: '08:30' },
  { id: 'periodic-pce', date: '2026-12-23', subtitle: '2026年11月收入、消费与PCE价格指数', time: '08:30' },
  { id: 'periodic-fomc-minutes', date: '2026-11-18', subtitle: '对应10月27–28日会议 · 官方已排期', time: '14:00' },
  { id: 'periodic-fomc-minutes', date: '2026-12-30', subtitle: '对应12月8–9日会议 · 官方已排期', time: '14:00', source: SOURCES.fedDecember },
  { id: 'periodic-beige-book', date: '2026-11-25', subtitle: '地区需求、就业、价格与信贷叙述', time: '14:00' },
  { id: 'periodic-fed-credit', date: '2026-11-02', title: 'SLOOS 银行贷款调查', subtitle: '贷款标准与需求 · 不等于实时资金流', time: '14:00' },
  { id: 'periodic-fed-credit', date: '2026-12-17', title: 'SCOOS 交易商融资调查', subtitle: '融资条款 · 与银行贷款调查分开解读', time: '14:00', source: SOURCES.fedDecember },
];

const PPI_DATES = ['2026-11-13', '2026-12-15', '2027-01-14', '2027-02-12', '2027-03-12', '2027-04-14', '2027-05-13', '2027-06-11', '2027-07-15', '2027-08-10', '2027-09-10', '2027-10-15', '2027-11-12', '2027-12-15'];
const RETAIL_DATES = ['2026-11-17', '2026-12-16', '2027-01-15', '2027-02-17', '2027-03-16', '2027-04-16', '2027-05-14', '2027-06-16', '2027-07-16', '2027-08-16', '2027-09-16', '2027-10-15', '2027-11-16', '2027-12-15'];
const priorMonth = (date: string) => {
  const value = new Date(`${date.slice(0, 7)}-01T12:00:00Z`);
  value.setUTCMonth(value.getUTCMonth() - 1);
  return `${value.getUTCFullYear()}年${value.getUTCMonth() + 1}月`;
};
PPI_DATES.forEach(date => RELEASES.push({ id: 'periodic-ppi', date, subtitle: `${priorMonth(date)}最终需求PPI`, time: '08:30' }));
RETAIL_DATES.forEach(date => RELEASES.push({ id: 'periodic-retail', date, subtitle: `${priorMonth(date)}零售与餐饮销售先行估计`, time: '08:30' }));
['2026-11-02', '2026-12-01'].forEach(date => RELEASES.push({ id: 'periodic-ism-manufacturing', date, subtitle: `${priorMonth(date)}制造业调查 · 官方排期`, time: '10:00' }));
['2026-11-04', '2026-12-03'].forEach(date => RELEASES.push({ id: 'periodic-ism-services', date, subtitle: `${priorMonth(date)}服务业调查 · 官方排期`, time: '10:00' }));

// Effective dates are not silently converted to the preceding close. MSCI's
// official 2026-08-12 PDF explicitly lists these eight announcement/effective pairs.
const MSCI_REVIEWS = [
  ['2026-11', '2026-11-11', '2026-12-01'],
  ['2027-02', '2027-02-09', '2027-03-01'],
  ['2027-05', '2027-05-10', '2027-05-28'],
  ['2027-08', '2027-08-12', '2027-09-01'],
  ['2027-11', '2027-11-11', '2027-12-01'],
  ['2028-02', '2028-02-10', '2028-03-01'],
  ['2028-05', '2028-05-11', '2028-06-01'],
  ['2028-08', '2028-08-14', '2028-09-01'],
];
MSCI_REVIEWS.forEach(([review, announcement, effective]) => {
  RELEASES.push({ id: 'periodic-msci-review', date: announcement, title: 'MSCI 定期审议公告', subtitle: `${review}审议 · 成分与权重以公告原文为准` });
  RELEASES.push({ id: 'periodic-msci-review', date: effective, title: 'MSCI 定期审议正式生效', subtitle: `${review}审议 · 生效前收盘观察 ${previousTradingDay(effective)}` });
});

// Only actual published NYSE dates; notably 2027-12-24 is CLOSED, not half day.
['2026-11-27', '2026-12-24', '2027-11-26', '2028-07-03', '2028-11-24'].forEach(date => RELEASES.push({
  id: 'periodic-early-close', date, subtitle: '股票核心时段13:00 ET结束 · 时段已确认，流动性待观察', time: '13:00',
}));

const definitionMap = new Map(DEFINITIONS.map(definition => [definition.id, definition]));

export function generatePeriodicEvents(year: number): CalendarEvent[] {
  return RELEASES.filter(release => release.date.startsWith(`${year}-`)).map(release => {
    const definition = definitionMap.get(release.id)!;
    return {
      id: `${release.id}-${release.date}`, ruleId: release.id,
      title: release.title ?? definition.name, subtitle: release.subtitle,
      date: release.date, ...(release.time ? { time: release.time } : {}),
      category: definition.category ?? 'macro', impact: definition.importance, certainty: 'official' as const,
      source: { ...(release.source ?? definition.source) }, description: definition.description,
      symbols: [...(definition.symbols ?? ['SPY', 'QQQ', 'IWM', 'TLT'])],
      stages: {
        before: {
          start: addTradingDays(release.date, -(definition.lead ?? 2)), end: previousTradingDay(release.date),
          title: '发布前核对', description: '系统配置的研究准备窗口；公开排期不代表机构已采取某种行动。', checks: [...definition.checks[0]],
        },
        during: {
          start: release.date, end: release.date,
          title: release.id === 'periodic-early-close' ? '提前收盘日' : '官方日程当日',
          description: '先核对原文、参考期和时刻，再区分数据事实与价格反应。', checks: [...definition.checks[1]],
        },
        after: {
          start: nextTradingDay(release.date), end: addTradingDays(release.date, definition.lag ?? 2),
          title: '发布后验证', description: '用后续数据验证解释；相邻宏观事件可能覆盖或改变原有反应。', checks: [...definition.checks[2]],
        },
      },
    };
  }).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '00:00').localeCompare(b.time ?? '00:00') || a.id.localeCompare(b.id));
}
