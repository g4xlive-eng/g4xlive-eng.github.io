import type { EventSource } from '../types';

export const INDEX_RULES_VERIFIED_AT = '2026-11-01';

export interface IndexRule {
  id: string;
  name: string;
  symbols: string[];
  rebalance: string;
  reconstitution: string;
  eligibility: string[];
  additionRemoval: string[];
  announcementTiming: string;
  confirmationBoundary: string;
  sources: EventSource[];
}

const source = (name: string, url: string): EventSource => ({ name, url, verifiedAt: INDEX_RULES_VERIFIED_AT });
export const INDEX_SOURCES = {
  nasdaq100: source('Nasdaq-100 官方方法论（2026版）', 'https://indexes.nasdaqomx.com/docs/methodology_NDX.pdf'),
  nasdaqChanges: source('Nasdaq 2026规则更新 FAQ（2026年7月）', 'https://indexes.nasdaqomx.com/docs/2026_NDX_Changes_FAQ.pdf'),
  nasdaqUpdate: source('Nasdaq 2026年5月规则更新说明', 'https://www.nasdaq.com/newsroom/nasdaq100-index-methodology-update-why-now'),
  composite: source('Nasdaq 官方：Composite与Nasdaq-100的差别', 'https://www.nasdaq.com/newsroom/nasdaq-composite-vs-nasdaq-100-what-investors-should-know'),
  spUS: source('S&P 美国指数方法论（2026年7月）', 'https://www.spglobal.com/spdji/en/documents/methodologies/methodology-sp-us-indices.pdf'),
  spPolicy: source('S&P 股票指数政策与惯例（2026年8月）', 'https://www.spglobal.com/spdji/en/documents/methodologies/methodology-sp-equity-indices-policies-practices.pdf'),
};

/** These are methodology summaries, never a list of announced or predicted candidates. */
export const INDEX_RULES: IndexRule[] = [
  {
    id: 'index-nasdaq100', name: '纳斯达克100', symbols: ['NDX', 'QQQ', 'QQQM'],
    rebalance: '3、6、9、12月调整权重，第三个周五之后首个交易日开盘生效；执行观察锚点是生效前一交易日收盘。集中度触发时可另行特别调权。',
    reconstitution: '12月年度重构。2026年5月1日新规生效后，3、6、9月季度调整也做排名审查及潜在增删，首次实施为2026年6月22日；不能再写成“只有12月才换公司”。',
    eligibility: [
      '主要在Nasdaq Global Select / Global Market上市的合资格非金融公司；普通股、合资格ADR等可纳入，REIT、SPAC不符合证券类型要求。',
      '一般须完成至少3个完整自然月交易（不含上市月），并达到流动性等条件；新规对前40大公司设Fast Entry例外。排名计入适用的未上市股，权重另按可上市股及低流通股约束计算。',
    ],
    additionRemoval: [
      '年度选择含前75名优先及原成员排名缓冲，最终以完整方法论和官方名单为准。季度审查可剔除排名125名以外成员、补足缺额；符合条件的前40大公司也可能直接纳入，使公司数暂时超过100。',
      'IPO / 转板Fast Entry：第7个交易日评估，第10个交易日通常公告，第15个交易日收盘后通常实施、下次开盘生效；须达到前40及其他条件，临近季度调整时另有合并/顺延安排。',
      '退市、转往不合资格交易所、并购、破产、行业改为金融等可触发临时剔除。只有公司数低于100且符合替换政策时才需补缺，不等同“一出必一进”。',
    ],
    announcementTiming: '定期公告规则：生效日前第6个交易日收盘后；排名/调权参考日是前一个月最后交易日。日历中的公告观察是规则窗口，实际名单、权重与任何延期须核对Nasdaq公告。',
    confirmationBoundary: '未接入实时官方成分公告流。系统不推定任何公司必然纳入或剔除，也不推定被动资金规模、价格方向或提前布局胜率。',
    sources: [INDEX_SOURCES.nasdaq100, INDEX_SOURCES.nasdaqChanges, INDEX_SOURCES.nasdaqUpdate],
  },
  {
    id: 'index-nasdaq-composite', name: '纳斯达克综合指数', symbols: ['COMP', 'IXIC', 'ONEQ'],
    rebalance: '按总上市市值加权并持续维护，不套用Nasdaq-100的季度集中度上限和12月年度换股日。',
    reconstitution: '符合基本资格的新上市证券通常在第2个交易日进入。属于持续纳入机制，不能把“纳指”一概当作QQQ跟踪的Nasdaq-100。',
    eligibility: ['覆盖Nasdaq上市的广泛合资格证券，包含金融与不同规模公司；基本上市与证券类型条件仍需满足。'],
    additionRemoval: ['新上市、退市、转板及其他公司行动按适用规则持续处理；没有固定100家公司目标，也没有统一年度大换股名单。'],
    announcementTiming: '跟踪具体新上市/退市及Nasdaq指数通知；本系统不人为生成每天一条无实际变更的事件。',
    confirmationBoundary: '第2交易日是条件规则，不是对任一未来IPO的纳入确认；须先核实上市日、证券资格和官方通知。',
    sources: [INDEX_SOURCES.composite],
  },
  {
    id: 'index-sp-us', name: '标普500 / 400 / 600', symbols: ['SPX', 'SPY', 'IVV', 'VOO', 'MDY', 'IJR'],
    rebalance: '3、6、9、12月季度更新股数及符合条件的流通比例（IWF），通常以第三周五收盘后为规则锚点；不是每季把全部成分重新选一遍。',
    reconstitution: 'S&P500、MidCap400、SmallCap600没有预设成分重构日。指数委员会按需增删，可能与季度维护同批公告，也可能年中临时发生。',
    eligibility: ['美国公司、合资格上市/证券类型，以及各指数适用的规模、流通比例、流动性和财务条件；达到门槛只是具备候选资格，不保证被选入。', 'Composite1500新纳入一般要求最近一季及最近连续四季合计GAAP持续经营净利润为正；IPO通常需交易满12个月，不把S&P全市场TMI的IPO快速纳入规则套到S&P500。'],
    additionRemoval: ['并购、退市、破产或明显不再合资格等可触发剔除；委员会可在500、400、600之间调整公司。规模短暂跌破新增门槛不等于当日自动剔除。'],
    announcementTiming: '成分增删通常至少提前3个工作日公告，委员会可例外缩短；具体生效时刻以每份新闻稿为准。不能预填“某季度必进某家公司”。',
    confirmationBoundary: '日历仅推算季度维护时点，未公告的公司名单保持未知；节假日和特别安排需核对官方日程。',
    sources: [INDEX_SOURCES.spUS, INDEX_SOURCES.spPolicy],
  },
  {
    id: 'index-sp-equal', name: '标普500等权重', symbols: ['SPXEW', 'RSP'],
    rebalance: '每季末月第三周五收盘后重设公司等权重目标（1/N）；多股权类别按规则拆分。价格参考日是该月第二个周五之前的周三，实施时实际权重会随价格漂移。',
    reconstitution: '成员随基础S&P500变更；季度等权重重设不代表季度另选500家公司。',
    eligibility: ['基础成员资格沿用S&P500；这里调整的是配置权重。'],
    additionRemoval: ['基础指数临时增删与等权重调整是两类事件；均须核对S&P官方实施通知，不能以RSP单日资金流反推官方成员决策。'],
    announcementTiming: '参考季度pro-forma和官方指数通知；本日历与标普季度维护共用节点，避免把同一日期重复解释为两次固定换股。',
    confirmationBoundary: '等权重调整说明相对权重的重设，不自动产生某一股票方向或确定性资金流结论。',
    sources: [INDEX_SOURCES.spUS],
  },
];
