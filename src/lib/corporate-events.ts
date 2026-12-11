import type { CalendarEvent, EventSource } from '../types';
import { getCompanyResearch } from './corporate-profiles';
export { getCompanyResearch } from './corporate-profiles';
import { addCalendarDays, addTradingDays, nextTradingDay, previousTradingDay } from './calendar';

export const CORPORATE_VERIFIED_AT = '2026-11-01';
export interface CorporateWatch {
  ticker:string;name:string;group:string;role:string;focus:string[];irUrl:string;
}
export const CORPORATE_WATCHLIST:CorporateWatch[] = [
  {ticker:'NVDA',name:'英伟达',group:'AI 与半导体',role:'AI加速计算与供应链预期',focus:['数据中心收入和下一季指引','毛利率、供给与客户集中度','产品交付和资本开支传导'],irUrl:'https://investor.nvidia.com/'},
  {ticker:'MSFT',name:'微软',group:'云与平台资本开支',role:'云增长与AI商业化',focus:['Azure增长口径','资本开支与折旧','AI商业化及订单兑现'],irUrl:'https://www.microsoft.com/en-us/Investor/'},
  {ticker:'AMZN',name:'亚马逊',group:'云与平台资本开支',role:'AWS、定制芯片与消费需求',focus:['AWS增速与利润率','资本开支和自研算力','零售利润与消费量价'],irUrl:'https://ir.aboutamazon.com/'},
  {ticker:'GOOGL',name:'Alphabet',group:'云与平台资本开支',role:'广告、云与AI算力投入',focus:['广告需求','云订单与利润率','资本开支及AI产品成本'],irUrl:'https://abc.xyz/investor/'},
  {ticker:'META',name:'Meta',group:'云与平台资本开支',role:'广告周期与AI基础设施预算',focus:['广告量价','次年资本开支区间','投入与自由现金流'],irUrl:'https://investor.atmeta.com/'},
  {ticker:'AVGO',name:'博通',group:'AI 与半导体',role:'定制加速器与网络需求',focus:['AI相关收入及指引','客户集中度与订单期限','网络和软件业务结构'],irUrl:'https://www.broadcom.com/company/investors'},
  {ticker:'TSM',name:'台积电',group:'AI 与半导体',role:'先进制程、封装与半导体需求',focus:['月营收与季节性','先进制程和封装利用率','资本开支、毛利率与汇率'],irUrl:'https://investor.tsmc.com/english'},
  {ticker:'ASML',name:'阿斯麦',group:'AI 与半导体',role:'设备订单与先进制程投资',focus:['新增订单与积压','地区结构及出口条件','客户扩产时点'],irUrl:'https://www.asml.com/en/investors'},
  {ticker:'MU',name:'美光',group:'AI 与半导体',role:'HBM、DRAM与存储供需',focus:['HBM供给与认证','存储价格、库存和毛利率','资本开支及产能时点'],irUrl:'https://investors.micron.com/'},
  {ticker:'AMD',name:'AMD',group:'AI 与半导体',role:'服务器CPU与AI加速器',focus:['数据中心收入与指引','加速器交付和毛利率','服务器与PC需求分化'],irUrl:'https://ir.amd.com/'},
  {ticker:'AAPL',name:'苹果',group:'消费与终端需求',role:'终端需求与硬件供应链',focus:['产品和地区需求','服务收入及毛利率','库存、渠道及下一季口径'],irUrl:'https://investor.apple.com/'},
  {ticker:'TSLA',name:'特斯拉',group:'消费与终端需求',role:'汽车需求、定价与新业务兑现',focus:['交付、价格与汽车毛利率','资本开支及现金流','新业务里程碑和可核验证据'],irUrl:'https://ir.tesla.com/'},
  {ticker:'WMT',name:'沃尔玛',group:'消费与终端需求',role:'消费量价与低价渠道需求',focus:['同店销售的量价结构','库存与利润率','消费分层与全年指引'],irUrl:'https://stock.walmart.com/'},
  {ticker:'COST',name:'开市客',group:'消费与终端需求',role:'会员消费、客流与商品价格',focus:['可比销售及客流','会员收入与续费','汽油/汇率影响的剔除口径'],irUrl:'https://investor.costco.com/'},
  {ticker:'HD',name:'家得宝',group:'消费与终端需求',role:'住房装修、专业客户与可选消费',focus:['同店销售、客单价和交易量','专业客户与大额项目','全年指引与利率敏感性'],irUrl:'https://ir.homedepot.com/'},
  {ticker:'JPM',name:'摩根大通',group:'银行与信用条件',role:'信贷、净息差与融资条件',focus:['净利息收入指引','信用成本、拨备及逾期','存款、资本与融资环境'],irUrl:'https://www.jpmorganchase.com/ir'},
  {ticker:'BAC',name:'美国银行',group:'银行与信用条件',role:'消费信用与利率敏感性',focus:['净利息收入','存款成本和资产负债久期','信用损失与贷款需求'],irUrl:'https://investor.bankofamerica.com/'},
  {ticker:'GS',name:'高盛',group:'银行与信用条件',role:'资本市场活动与机构风险偏好代理',focus:['投行业务积压','交易收入及融资活动','管理层对客户活动的公开说明'],irUrl:'https://www.goldmansachs.com/investor-relations/'},
  {ticker:'ORCL',name:'甲骨文',group:'企业软件与AI应用',role:'企业云合同与算力供给兑现',focus:['订单积压与确认收入节奏','云资本开支和融资','合同集中度与现金流'],irUrl:'https://investor.oracle.com/'},
  {ticker:'CRM',name:'Salesforce',group:'企业软件与AI应用',role:'企业软件预算与AI应用变现',focus:['订阅增长和剩余履约义务','AI应用的实际收入贡献','利润率、回购和现金流'],irUrl:'https://investor.salesforce.com/'},
];

const researchedCompanies:CorporateWatch[] = [
  {
    "ticker": "AAPL",
    "name": "苹果",
    "group": "消费电子与终端",
    "role": "权重指数与终端需求的观察锚，不能直接替代全半导体需求",
    "focus": [
      "iPhone及地区收入与下一季管理层口径",
      "产品与服务毛利率、库存和渠道",
      "存储及关键元件成本、供给与假日季需求"
    ],
    "irUrl": "https://investor.apple.com/"
  },
  {
    "ticker": "AMD",
    "name": "AMD",
    "group": "AI 与半导体",
    "role": "AI加速器、服务器CPU与PC需求的交叉验证锚",
    "focus": [
      "Data Center收入、Instinct交付与下一季指引",
      "EPYC服务器与PC/游戏分部需求是否同向",
      "毛利率、供应限制及出口政策口径"
    ],
    "irUrl": "https://ir.amd.com/"
  },
  {
    "ticker": "ARM",
    "name": "Arm",
    "group": "AI 与半导体",
    "role": "芯片授权与版税、手机至数据中心IP渗透观察",
    "focus": [
      "Royalty与License分开看，避免大额授权合同造成混淆",
      "数据中心版税与新平台交付/收入确认",
      "年度指引与研发投入、毛利及费用"
    ],
    "irUrl": "https://investors.arm.com/"
  },
  {
    "ticker": "QCOM",
    "name": "高通",
    "group": "AI 与半导体",
    "role": "手机、汽车与物联网需求分化观察，非纯AI服务器代理",
    "focus": [
      "QCT手机、汽车、IoT分项收入及下一季口径",
      "QTL授权收入与利润率单独观察",
      "客户产品周期、库存、存储成本与供给约束"
    ],
    "irUrl": "https://investor.qualcomm.com/"
  },
  {
    "ticker": "ANET",
    "name": "Arista Networks",
    "group": "AI 网络与光通信",
    "role": "云客户网络资本开支、以太网AI集群需求观察",
    "focus": [
      "云及AI网络业务实际收入与下一季指引",
      "订单交付、客户集中度与高速交换产品转换",
      "毛利率与费用率，区分产品发布与已确认收入"
    ],
    "irUrl": "https://investors.arista.com/"
  },
  {
    "ticker": "LITE",
    "name": "Lumentum",
    "group": "AI 网络与光通信",
    "role": "AI数据中心光互连需求、产能与交付瓶颈观察",
    "focus": [
      "云/数据中心光通信实际收入与下一季指引",
      "激光器/模块等产品交付、产能爬坡与毛利率",
      "订单能见度、客户集中度及资本开支"
    ],
    "irUrl": "https://investor.lumentum.com/"
  },
  {
    "ticker": "ETN",
    "name": "伊顿",
    "group": "算力电力基础设施",
    "role": "数据中心供配电、工业需求及在手订单的交叉验证",
    "focus": [
      "电气业务订单、积压与有机增长",
      "数据中心订单转化、交付能力与资本开支",
      "利润率及全年指引；区分工业与数据中心需求"
    ],
    "irUrl": "https://www.eaton.com/us/en-us/company/investor-relations.html"
  },
  {
    "ticker": "PLTR",
    "name": "Palantir",
    "group": "企业软件与AI应用",
    "role": "企业AI商业化与软件预算观察，不是GPU订单的直接证据",
    "focus": [
      "美国商业收入、合同与实际收入转化",
      "政府与商业分开，客户集中度和大单期限",
      "下一季指引、经营利润及现金流"
    ],
    "irUrl": "https://investors.palantir.com/"
  },
  {
    "ticker": "NET",
    "name": "Cloudflare",
    "group": "企业软件与AI应用",
    "role": "云网络、安全与开发者需求观察，不代表超大云厂商资本开支",
    "focus": [
      "收入、下一季指引与剩余履约义务",
      "大客户及采用情况与实际收入兑现",
      "毛利率、经营现金流及AI产品变现"
    ],
    "irUrl": "https://www.cloudflare.net/"
  },
  {
    "ticker": "NVO",
    "name": "诺和诺德",
    "group": "医药与医疗",
    "role": "GLP-1、减重与糖尿病药物需求和净价",
    "focus": [
      "Wegovy/Ozempic/Rybelsus的销量、净价与渠道结构",
      "全年收入/经营利润指引及可比CER调整口径",
      "产能、医保覆盖和GLP-1竞争格局；对照LLY而非概括全部医药"
    ],
    "irUrl": "https://www.novonordisk.com/investors.html"
  },
  {
    "ticker": "PFE",
    "name": "辉瑞",
    "group": "医药与医疗",
    "role": "大型制药公司产品组合、疫苗与成本指引",
    "focus": [
      "核心产品组合增长与COVID相关收入分别拆分",
      "全年业绩/费用指引、成本节约与现金流",
      "肿瘤等新产品的实际收入兑现和专利/价格压力"
    ],
    "irUrl": "https://investors.pfizer.com/"
  },
  {
    "ticker": "AMGN",
    "name": "安进",
    "group": "医药与医疗",
    "role": "大型生物药组合、创新药增长与生物类似药压力",
    "focus": [
      "Repatha/Evenity及肿瘤、罕见病产品的量价拆分",
      "Prolia/Xgeva等存量药的生物类似药竞争",
      "全年指引、研发投入与MariTide等管线里程碑；临床数据不预设利好"
    ],
    "irUrl": "https://investors.amgen.com/"
  },
  {
    "ticker": "VRTX",
    "name": "Vertex",
    "group": "医药与医疗",
    "role": "囊性纤维化现金流与新产品商业化",
    "focus": [
      "CF业务增长及ALYFTREK与TRIKAFTA组合转换",
      "CASGEVY/JOURNAVX商业化及非CF收入兑现",
      "全年收入/费用指引与后期管线时间表"
    ],
    "irUrl": "https://investors.vrtx.com/"
  },
  {
    "ticker": "MRNA",
    "name": "Moderna",
    "group": "医药与医疗",
    "role": "疫苗季节性需求、现金消耗与mRNA管线",
    "focus": [
      "呼吸道疫苗产品销售及季节性/库存影响",
      "经营费用和现金余额指引、现金消耗",
      "肿瘤及其他mRNA项目的临床/监管里程碑与商业化兑现"
    ],
    "irUrl": "https://investors.modernatx.com/"
  },
  {
    "ticker": "MCK",
    "name": "麦克森",
    "group": "医药与医疗",
    "role": "药品分销、处方使用与医疗渠道",
    "focus": [
      "美国药品分销/专业药需求及处方业务",
      "分部利润与营运资金，不以低毛利渠道总收入代替药企盈利",
      "全年指引与渠道库存/客户组合变化"
    ],
    "irUrl": "https://investor.mckesson.com/"
  },
  {
    "ticker": "IDXX",
    "name": "爱德士",
    "group": "医药与医疗",
    "role": "兽医诊断、宠物医疗需求与耗材利用率",
    "focus": [
      "宠物就诊量及兽医诊断使用频率",
      "仪器安装、耗材/参考实验室的持续收入",
      "全年增长和利润率指引，区分价格提升与真实检测量"
    ],
    "irUrl": "https://ir.idexx.com/"
  },
  {
    "ticker": "LLY",
    "name": "礼来",
    "group": "医药与医疗",
    "role": "GLP-1需求、净价、产能及创新药组合",
    "focus": [
      "Mounjaro/Zepbound增长与实现净价、医保覆盖",
      "全年指引与产能/投入节奏；剔除一次性收入及并购研发费用",
      "与NVO同口径比较，区分行业扩容和份额迁移"
    ],
    "irUrl": "https://investor.lilly.com/"
  },
  {
    "ticker": "UNH",
    "name": "联合健康",
    "group": "医药与医疗",
    "role": "支付端医疗费用、保险承保与医疗使用",
    "focus": [
      "医疗成本率及医疗利用率",
      "Optum与保险业务分部利润",
      "全年指引和下一年度定价/会员结构"
    ],
    "irUrl": "https://www.unitedhealthgroup.com/investors.html"
  },
  {
    "ticker": "JNJ",
    "name": "强生",
    "group": "医药与医疗",
    "role": "创新药与医疗器械需求",
    "focus": [
      "Innovative Medicine与MedTech分部增长分别核对",
      "核心产品增长与专利/生物类似药压力",
      "全年指引及一次性诉讼/并购费用的剔除口径"
    ],
    "irUrl": "https://investor.jnj.com/"
  },
  {
    "ticker": "MRK",
    "name": "默沙东",
    "group": "医药与医疗",
    "role": "肿瘤、疫苗及新产品组合",
    "focus": [
      "KEYTRUDA等产品收入与增长的量价拆分",
      "疫苗及新产品的商业化进展",
      "全年指引、专利集中风险与后期研发支出"
    ],
    "irUrl": "https://www.merck.com/investor-relations/"
  },
  {
    "ticker": "MAR",
    "name": "万豪",
    "group": "消费与出行",
    "role": "酒店入住率、房价和旅行需求",
    "focus": [
      "RevPAR量价拆分",
      "地区需求与全年指引",
      "客房扩张与费用"
    ],
    "irUrl": "https://marriott.gcs-web.com/"
  },
  {
    "ticker": "SHOP",
    "name": "Shopify",
    "group": "消费与电商",
    "role": "商户GMV、消费与电商基础设施需求",
    "focus": [
      "GMV与收入兑现",
      "利润率及现金流",
      "节日季管理层指引"
    ],
    "irUrl": "https://www.shopify.com/investors"
  },
  {
    "ticker": "TM",
    "name": "丰田",
    "group": "汽车与工业",
    "role": "汽车销量、混动需求、汇率与成本",
    "focus": [
      "地区销量及量价",
      "汇率、关税和成本",
      "全年产销及经营利润指引"
    ],
    "irUrl": "https://global.toyota/en/ir/"
  },
  {
    "ticker": "ENB",
    "name": "Enbridge",
    "group": "能源与基建",
    "role": "能源管道吞吐、现金流和资本开支",
    "focus": [
      "管道吞吐和分部现金流",
      "项目投资及杠杆",
      "分红覆盖和全年指引"
    ],
    "irUrl": "https://www.enbridge.com/investment-center"
  },
  {
    "ticker": "ANT",
    "name": "Anthropic",
    "group": "企业软件与AI应用",
    "role": "前沿大模型企业级商业化、API/Claude 订阅 ARR 与算力效率核心锚",
    "focus": [
      "企业级 Claude ARR 增速、净留存率与推理毛利率",
      "云厂商算力合作协议、训练资本开支与现金消耗",
      "IPO 后 180 天锁定期节点、董事/高管公开市场增持与 AI 监管合规"
    ],
    "irUrl": "https://www.sec.gov/edgar/browse/?CIK=0002130357"
  },
  {
    "ticker": "SPCX",
    "name": "SpaceX",
    "group": "商业航天与算力基建",
    "role": "全球商业发射垄断龙头、Starlink 卫星互联网现金牛与 AI 算力基础设施锚",
    "focus": [
      "Starlink 订阅用户净增、ARPU、直连手机频谱与自由现金流",
      "Starship 星舰 FAA 环评/发射许可节奏与国防商业发射订单",
      "513 亿美元 GPU 算力集群租赁交付进度及独立上市战略估值"
    ],
    "irUrl": "https://www.sec.gov/edgar/browse/?CIK=0001181412"
  }
];
for(const company of researchedCompanies){const index=CORPORATE_WATCHLIST.findIndex(item=>item.ticker===company.ticker);if(index>=0)CORPORATE_WATCHLIST[index]=company;else CORPORATE_WATCHLIST.unshift(company);}
const src=(name:string,url:string):EventSource=>({name,url,verifiedAt:CORPORATE_VERIFIED_AT});
export const CORPORATE_SOURCES = {
  nvda:src('NVIDIA 官方财报会议公告（2026-10-28）','https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Sets-Conference-Call-for-Third-Quarter-Financial-Results/default.aspx'),
  tsm:src('TSMC 官方 Financial Calendar','https://investor.cld.tsmc.com/english/financial-calendar'),
  ignite:src('Microsoft Ignite 官方活动页','https://ignite.microsoft.com/en-US/home'),
  reinvent:src('AWS re:Invent 官方活动页','https://aws.amazon.com/events/reinvent/'),
  wmt:src('Walmart 官方 FY2027 Q3 财报活动','https://corporate.walmart.com/news/events/fy2027-q3-earnings-release'),
  hd:src('Home Depot 官方活动日历','https://ir.homedepot.com/events-and-presentations'),
  jpm:src('JPMorganChase 官方活动日历','https://www.jpmorganchase.com/ir/events'),
  jpm2027:src('JPMorganChase 官方2027财报排期公告（2026-10-27）','https://www.jpmorganchase.com/ir/news/2026/jpmc-updates-2027-earnings-release-date-info'),
  gtc:src('NVIDIA GTC 官方大会首页','https://www.nvidia.com/gtc/'),
};
type Spec={id:string;ticker:string;title:string;date:string;time?:string;source:EventSource;kind:'earnings'|'call'|'activity'|'revenue';importance:1|2|3|4|5;group?:string;note?:string;period?:string;session?:'before-open'|'after-close'|'during'|'all-day'|'unknown'|'morning'};
const SPECS:Spec[] = [
  {id:'nvda-fy2027-q3-release',ticker:'NVDA',title:'NVDA 财报公布 · FY2027 Q3',date:'2026-11-17',time:'16:20',source:CORPORATE_SOURCES.nvda,kind:'earnings',importance:5,group:'nvda-fy2027-q3',note:'公司公告为约16:20 ET公布；17:00 ET电话会是另一节点。'},
  {id:'nvda-fy2027-q3-call',ticker:'NVDA',title:'NVDA 财报电话会与指引',date:'2026-11-17',time:'17:00',source:CORPORATE_SOURCES.nvda,kind:'call',importance:5,group:'nvda-fy2027-q3'},
  ...[['2026-11-10','2026年10月'],['2026-12-10','2026年11月'],['2027-01-08','2026年12月']].map(([date,period]):Spec=>({id:`tsm-revenue-${period}`,ticker:'TSM',title:`TSM 月营收 · ${period}`,date,time:'00:30',source:CORPORATE_SOURCES.tsm,kind:'revenue',importance:4,note:'官方13:30台北时间；本条已换算纽约时间。月营收不等于完整财报或利润指引。'})),
  {id:'wmt-fy2027-q3-release',ticker:'WMT',title:'WMT 财报材料 · FY2027 Q3',date:'2026-11-19',time:'07:00',source:CORPORATE_SOURCES.wmt,kind:'earnings',importance:4,group:'wmt-fy2027-q3',note:'公司公告约06:00美国中部时间发布材料，已换算约07:00 ET。'},
  {id:'wmt-fy2027-q3-call',ticker:'WMT',title:'WMT 财报电话会与消费指引',date:'2026-11-19',time:'08:00',source:CORPORATE_SOURCES.wmt,kind:'call',importance:4,group:'wmt-fy2027-q3',note:'公司公告07:00美国中部时间，已换算08:00 ET。'},
  {id:'hd-2026-q3',ticker:'HD',title:'HD 第三季度财报活动',date:'2026-11-17',time:'09:00',source:CORPORATE_SOURCES.hd,kind:'earnings',importance:4},
  {id:'jpm-boston-2026',ticker:'JPM',title:'JPM 银行业分析师会议发言',date:'2026-11-05',time:'08:50',source:CORPORATE_SOURCES.jpm,kind:'activity',importance:2,note:'仅确认公开活动排期；不预设会发布新的业绩指引。'},
  {id:'jpm-2026-q4-call',ticker:'JPM',title:'JPM 第四季度财报电话会',date:'2027-01-14',time:'08:30',source:CORPORATE_SOURCES.jpm,kind:'call',importance:5},
];
SPECS.push(...[
  {
    "id": "aapl-2026-11-02-call",
    "ticker": "AAPL",
    "title": "AAPL 财报电话会与指引 · FY2026 Q4",
    "date": "2026-11-02",
    "kind": "call",
    "importance": 4,
    "group": "aapl-2026-11-02",
    "period": "FY2026 Q4",
    "session": "after-close",
    "source": {
      "name": "Apple 官方 Investor Updates（正常浏览器直接核验）",
      "url": "https://investor.apple.com/investor-relations/default.aspx",
      "verifiedAt": "2026-11-01"
    },
    "note": "官方IR已确认电话会；本条未取得精确财报发布时间，不按二手报道补16:30。页面无单独公告发布日期，2026-11-01直接核验。",
    "time": "17:00"
  },
  {
    "id": "amd-2026-11-03-earnings",
    "ticker": "AMD",
    "title": "AMD 财报公布 · 2026 Q3",
    "date": "2026-11-03",
    "kind": "earnings",
    "importance": 5,
    "group": "amd-2026-11-03",
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "AMD 官方排期公告（2026-10-06）",
      "url": "https://ir.amd.com/news-events/press-releases/detail/1300/amd-to-report-fiscal-third-quarter-2026-financial-results",
      "verifiedAt": "2026-11-01"
    },
    "note": ""
  },
  {
    "id": "amd-2026-11-03-call",
    "ticker": "AMD",
    "title": "AMD 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-03",
    "kind": "call",
    "importance": 5,
    "group": "amd-2026-11-03",
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "AMD 官方排期公告（2026-10-06）",
      "url": "https://ir.amd.com/news-events/press-releases/detail/1300/amd-to-report-fiscal-third-quarter-2026-financial-results",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "17:00"
  },
  {
    "id": "arm-2026-11-04-earnings",
    "ticker": "ARM",
    "title": "ARM 财报公布 · FY2027 Q2",
    "date": "2026-11-04",
    "kind": "earnings",
    "importance": 4,
    "group": "arm-2026-11-04",
    "period": "FY2027 Q2",
    "session": "after-close",
    "source": {
      "name": "Arm 官方排期公告（2026-10-05）",
      "url": "https://newsroom.arm.com/news/arm-announces-earnings-release-date-for-second-quarter-fiscal-year-ending-2027",
      "verifiedAt": "2026-11-01"
    },
    "note": ""
  },
  {
    "id": "arm-2026-11-04-call",
    "ticker": "ARM",
    "title": "ARM 财报电话会与指引 · FY2027 Q2",
    "date": "2026-11-04",
    "kind": "call",
    "importance": 4,
    "group": "arm-2026-11-04",
    "period": "FY2027 Q2",
    "session": "after-close",
    "source": {
      "name": "Arm 官方排期公告（2026-10-05）",
      "url": "https://newsroom.arm.com/news/arm-announces-earnings-release-date-for-second-quarter-fiscal-year-ending-2027",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "17:00"
  },
  {
    "id": "qcom-2026-11-04-earnings",
    "ticker": "QCOM",
    "title": "QCOM 财报公布 · FY2026 Q4及全年",
    "date": "2026-11-04",
    "kind": "earnings",
    "importance": 4,
    "group": "qcom-2026-11-04",
    "period": "FY2026 Q4及全年",
    "session": "after-close",
    "source": {
      "name": "Qualcomm 官方排期公告（2026-10-22）",
      "url": "https://www.qualcomm.com/news/releases/2026/10/qualcomm-schedules-fourth-quarter-and-fiscal-2026-earnings-relea",
      "verifiedAt": "2026-11-01"
    },
    "note": ""
  },
  {
    "id": "qcom-2026-11-04-call",
    "ticker": "QCOM",
    "title": "QCOM 财报电话会与指引 · FY2026 Q4及全年",
    "date": "2026-11-04",
    "kind": "call",
    "importance": 4,
    "group": "qcom-2026-11-04",
    "period": "FY2026 Q4及全年",
    "session": "after-close",
    "source": {
      "name": "Qualcomm 官方排期公告（2026-10-22）",
      "url": "https://www.qualcomm.com/news/releases/2026/10/qualcomm-schedules-fourth-quarter-and-fiscal-2026-earnings-relea",
      "verifiedAt": "2026-11-01"
    },
    "note": "官方13:45 PT换算16:45 ET；不是财报发布时间。",
    "time": "16:45"
  },
  {
    "id": "anet-2026-11-03-earnings",
    "ticker": "ANET",
    "title": "ANET 财报公布 · 2026 Q3",
    "date": "2026-11-03",
    "kind": "earnings",
    "importance": 5,
    "group": "anet-2026-11-03",
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "Arista 官方排期公告（2026-10-06）",
      "url": "https://www.arista.com/en/company/news/press-release/24817-pr-20261006",
      "verifiedAt": "2026-11-01"
    },
    "note": ""
  },
  {
    "id": "anet-2026-11-03-call",
    "ticker": "ANET",
    "title": "ANET 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-03",
    "kind": "call",
    "importance": 5,
    "group": "anet-2026-11-03",
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "Arista 官方排期公告（2026-10-06）",
      "url": "https://www.arista.com/en/company/news/press-release/24817-pr-20261006",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "16:30"
  },
  {
    "id": "lite-2026-11-05-earnings",
    "ticker": "LITE",
    "title": "LITE 财报公布 · FY2027 Q1",
    "date": "2026-11-05",
    "kind": "earnings",
    "importance": 4,
    "group": "lite-2026-11-05",
    "period": "FY2027 Q1",
    "session": "after-close",
    "source": {
      "name": "Lumentum 官方排期公告（2026-10-05）",
      "url": "https://investor.lumentum.com/financial-news-releases/news-details/2026/Lumentum-Announces-Reporting-Date-for-Fiscal-First-Quarter-2027-Financial-Results/default.aspx",
      "verifiedAt": "2026-11-01"
    },
    "note": ""
  },
  {
    "id": "lite-2026-11-05-call",
    "ticker": "LITE",
    "title": "LITE 财报电话会与指引 · FY2027 Q1",
    "date": "2026-11-05",
    "kind": "call",
    "importance": 4,
    "group": "lite-2026-11-05",
    "period": "FY2027 Q1",
    "session": "after-close",
    "source": {
      "name": "Lumentum 官方排期公告（2026-10-05）",
      "url": "https://investor.lumentum.com/financial-news-releases/news-details/2026/Lumentum-Announces-Reporting-Date-for-Fiscal-First-Quarter-2027-Financial-Results/default.aspx",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "17:00"
  },
  {
    "id": "etn-2026-11-03-earnings",
    "ticker": "ETN",
    "title": "ETN 财报公布 · 2026 Q3",
    "date": "2026-11-03",
    "kind": "earnings",
    "importance": 4,
    "group": "etn-2026-11-03",
    "period": "2026 Q3",
    "session": "before-open",
    "source": {
      "name": "Eaton 官方财报与电话会页面（2026-11-01核验）",
      "url": "https://www.eaton.com/us/en-us/company/investor-relations/financial-presentations-webcasts.html",
      "verifiedAt": "2026-11-01"
    },
    "note": ""
  },
  {
    "id": "etn-2026-11-03-call",
    "ticker": "ETN",
    "title": "ETN 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-03",
    "kind": "call",
    "importance": 4,
    "group": "etn-2026-11-03",
    "period": "2026 Q3",
    "session": "regular-session",
    "source": {
      "name": "Eaton 官方财报与电话会页面（2026-11-01核验）",
      "url": "https://www.eaton.com/us/en-us/company/investor-relations/financial-presentations-webcasts.html",
      "verifiedAt": "2026-11-01"
    },
    "note": "财报盘前；11:00 ET是电话会。",
    "time": "11:00"
  },
  {
    "id": "pltr-2026-11-02-earnings",
    "ticker": "PLTR",
    "title": "PLTR 财报公布 · 2026 Q3",
    "date": "2026-11-02",
    "kind": "earnings",
    "importance": 4,
    "group": "pltr-2026-11-02",
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "Palantir 官方财报日历及排期公告（2026-10-12）",
      "url": "https://investors.palantir.com/events",
      "verifiedAt": "2026-11-01"
    },
    "note": ""
  },
  {
    "id": "pltr-2026-11-02-call",
    "ticker": "PLTR",
    "title": "PLTR 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-02",
    "kind": "call",
    "importance": 4,
    "group": "pltr-2026-11-02",
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "Palantir 官方财报日历及排期公告（2026-10-12）",
      "url": "https://investors.palantir.com/events",
      "verifiedAt": "2026-11-01"
    },
    "note": "日期在官方Events页确认；电话会时刻来自2026-10-12官方排期公告检索全文。",
    "time": "17:00"
  },
  {
    "id": "net-2026-11-05-earnings",
    "ticker": "NET",
    "title": "NET 财报公布 · 2026 Q3",
    "date": "2026-11-05",
    "kind": "earnings",
    "importance": 4,
    "group": "net-2026-11-05",
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "Cloudflare 官方排期公告（2026-10-13）",
      "url": "https://www.cloudflare.net/news/news-details/2026/Cloudflare-Announces-Date-of-Third-Quarter-2026-Financial-Results/default.aspx",
      "verifiedAt": "2026-11-01"
    },
    "note": ""
  },
  {
    "id": "net-2026-11-05-call",
    "ticker": "NET",
    "title": "NET 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-05",
    "kind": "call",
    "importance": 4,
    "group": "net-2026-11-05",
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "Cloudflare 官方排期公告（2026-10-13）",
      "url": "https://www.cloudflare.net/news/news-details/2026/Cloudflare-Announces-Date-of-Third-Quarter-2026-Financial-Results/default.aspx",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "17:00"
  },
  {
    "id": "nvo-2026-11-04-earnings",
    "ticker": "NVO",
    "title": "NVO 财报公布 · 2026 Q3 / 前九个月",
    "date": "2026-11-04",
    "kind": "earnings",
    "importance": 5,
    "group": "nvo-2026-11-04",
    "period": "2026 Q3 / 前九个月",
    "session": "before-open",
    "source": {
      "name": "Novo Nordisk 官方Q2披露及财务日历",
      "url": "https://www.sec.gov/Archives/edgar/data/353278/000035327826000023/caq22026.htm",
      "verifiedAt": "2026-11-01"
    },
    "note": "官方日历默认季度结果约07:30 CET，日期确定；本记录不把默认时刻当成逐次保证，未填精确time。"
  },
  {
    "id": "nvo-2026-11-04-call",
    "ticker": "NVO",
    "title": "NVO 财报电话会与指引 · 2026 Q3 / 前九个月",
    "date": "2026-11-04",
    "kind": "call",
    "importance": 5,
    "group": "nvo-2026-11-04",
    "period": "2026 Q3 / 前九个月",
    "session": "before-open",
    "source": {
      "name": "Novo Nordisk 官方Financial Calendar",
      "url": "https://www.novonordisk.com/investors/financial-calendar.html",
      "verifiedAt": "2026-11-01"
    },
    "note": "官方13:00 CET / 07:00 EST电话会。此网页搜索索引可读，直接HTML为动态内容。",
    "time": "07:00"
  },
  {
    "id": "nvo-2027-02-03-earnings",
    "ticker": "NVO",
    "title": "NVO 财报公布 · FY2026 / 全年",
    "date": "2027-02-03",
    "kind": "earnings",
    "importance": 5,
    "group": "nvo-2027-02-03",
    "period": "FY2026 / 全年",
    "session": "before-open",
    "source": {
      "name": "Novo Nordisk Q2 2026官方演示-财务日历",
      "url": "https://www.novonordisk.com/content/dam/nncorp/global/en/investors/pdfs/financial-results/2026/Q2-2026-Full%20presentation.pdf",
      "verifiedAt": "2026-11-01"
    },
    "note": "公司已明确2027-02-03全年结果日期；精确时刻尚未单独核验。"
  },
  {
    "id": "pfe-2026-11-03-earnings",
    "ticker": "PFE",
    "title": "PFE 财报公布 · 2026 Q3",
    "date": "2026-11-03",
    "kind": "earnings",
    "importance": 4,
    "group": "pfe-2026-11-03",
    "period": "2026 Q3",
    "session": "morning",
    "source": {
      "name": "Pfizer 官方2026-09-22财报电话会公告",
      "url": "https://www.pfizer.com/news/press-release/press-release-detail/pfizer-invites-public-view-and-listen-webcast-november-3",
      "verifiedAt": "2026-11-01"
    },
    "note": "公告只说明that morning发布，未给精确发布时间；按晨间发布记录，不把10:00电话会当发布时间。"
  },
  {
    "id": "pfe-2026-11-03-call",
    "ticker": "PFE",
    "title": "PFE 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-03",
    "kind": "call",
    "importance": 4,
    "group": "pfe-2026-11-03",
    "period": "2026 Q3",
    "session": "regular",
    "source": {
      "name": "Pfizer 官方2026-09-22财报电话会公告",
      "url": "https://www.pfizer.com/news/press-release/press-release-detail/pfizer-invites-public-view-and-listen-webcast-november-3",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "10:00"
  },
  {
    "id": "amgn-2026-11-03-earnings",
    "ticker": "AMGN",
    "title": "AMGN 财报公布 · 2026 Q3",
    "date": "2026-11-03",
    "kind": "earnings",
    "importance": 5,
    "group": "amgn-2026-11-03",
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "Amgen 官方2026-10-28公告",
      "url": "https://www.amgen.com/newsroom/press-releases/2026/10/amgen-announces-webcast-of-2026-third-quarter-financial-results",
      "verifiedAt": "2026-11-01"
    },
    "note": "官方仅确认收盘后发布，精确发布分钟未公告。"
  },
  {
    "id": "amgn-2026-11-03-call",
    "ticker": "AMGN",
    "title": "AMGN 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-03",
    "kind": "call",
    "importance": 5,
    "group": "amgn-2026-11-03",
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "Amgen 官方2026-10-28公告",
      "url": "https://www.amgen.com/newsroom/press-releases/2026/10/amgen-announces-webcast-of-2026-third-quarter-financial-results",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "16:30"
  },
  {
    "id": "vrtx-2026-11-02-earnings",
    "ticker": "VRTX",
    "title": "VRTX 财报公布 · 2026 Q3",
    "date": "2026-11-02",
    "kind": "earnings",
    "importance": 5,
    "group": "vrtx-2026-11-02",
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "Vertex 官方2026-10-07财报公告",
      "url": "https://investors.vrtx.com/node/35036/pdf",
      "verifiedAt": "2026-11-01"
    },
    "note": "收盘后发布，不编精确发布分钟。"
  },
  {
    "id": "vrtx-2026-11-02-call",
    "ticker": "VRTX",
    "title": "VRTX 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-02",
    "kind": "call",
    "importance": 5,
    "group": "vrtx-2026-11-02",
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "Vertex 官方2026-10-07财报公告",
      "url": "https://investors.vrtx.com/node/35036/pdf",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "16:30"
  },
  {
    "id": "mrna-2026-11-06-call",
    "ticker": "MRNA",
    "title": "MRNA 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-06",
    "kind": "call",
    "importance": 4,
    "group": "mrna-2026-11-06",
    "period": "2026 Q3",
    "session": "before-open",
    "source": {
      "name": "Moderna 官方Events & Presentations",
      "url": "https://investors.modernatx.com/events-presentations",
      "verifiedAt": "2026-11-01"
    },
    "note": "官方公司媒体室及IR确认08:00 ET报告财报并更新业务；不另造独立财报发布分钟。",
    "time": "08:00"
  },
  {
    "id": "mck-2026-11-04-earnings",
    "ticker": "MCK",
    "title": "MCK 财报公布 · FY2027 Q2",
    "date": "2026-11-04",
    "kind": "earnings",
    "importance": 4,
    "group": "mck-2026-11-04",
    "period": "FY2027 Q2",
    "session": "after-close",
    "source": {
      "name": "McKesson 官方2026-09-23财报日期公告",
      "url": "https://investor.mckesson.com/news/financial-news/2026/McKesson-Corporation-Announces-Second-Quarter-Fiscal-2027-Earnings-Release-Date/default.aspx",
      "verifiedAt": "2026-11-01"
    },
    "note": "公司财年为FY2027 Q2，不误写为日历年Q3。"
  },
  {
    "id": "mck-2026-11-04-call",
    "ticker": "MCK",
    "title": "MCK 财报电话会与指引 · FY2027 Q2",
    "date": "2026-11-04",
    "kind": "call",
    "importance": 4,
    "group": "mck-2026-11-04",
    "period": "FY2027 Q2",
    "session": "after-close",
    "source": {
      "name": "McKesson 官方2026-09-23财报日期公告",
      "url": "https://investor.mckesson.com/news/financial-news/2026/McKesson-Corporation-Announces-Second-Quarter-Fiscal-2027-Earnings-Release-Date/default.aspx",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "16:30"
  },
  {
    "id": "idxx-2026-11-02-earnings",
    "ticker": "IDXX",
    "title": "IDXX 财报公布 · 2026 Q3",
    "date": "2026-11-02",
    "kind": "earnings",
    "importance": 4,
    "group": "idxx-2026-11-02",
    "period": "2026 Q3",
    "session": "before-open",
    "source": {
      "name": "IDEXX 官方2026-10-01财报公告",
      "url": "https://ir.idexx.com/news-events/press-releases/detail/419/idexx-laboratories-to-release-2026-third-quarter-financial-results",
      "verifiedAt": "2026-11-01"
    },
    "note": ""
  },
  {
    "id": "idxx-2026-11-02-call",
    "ticker": "IDXX",
    "title": "IDXX 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-02",
    "kind": "call",
    "importance": 4,
    "group": "idxx-2026-11-02",
    "period": "2026 Q3",
    "session": "before-open",
    "source": {
      "name": "IDEXX 官方2026-10-01财报公告",
      "url": "https://ir.idexx.com/news-events/press-releases/detail/419/idexx-laboratories-to-release-2026-third-quarter-financial-results",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "08:30"
  },
  {
    "id": "lly-2026-10-29-results",
    "ticker": "LLY",
    "title": "LLY 已披露财报 · 2026 Q3",
    "date": "2026-10-29",
    "kind": "earnings",
    "importance": 4,
    "period": "2026 Q3",
    "session": "unknown",
    "source": {
      "name": "Lilly 官方2026-10-29财报",
      "url": "https://investor.lilly.com/news-releases/news-release-details/lilly-reports-third-quarter-2026-financial-results-raises-full",
      "verifiedAt": "2026-11-01"
    },
    "note": "已发生节点，仅作本月比较基线；未核实精确发布时刻。"
  },
  {
    "id": "unh-2026-10-13-results",
    "ticker": "UNH",
    "title": "UNH 已披露财报 · 2026 Q3",
    "date": "2026-10-13",
    "kind": "earnings",
    "importance": 4,
    "period": "2026 Q3",
    "session": "unknown",
    "source": {
      "name": "UHG 官方2026-10-13财报",
      "url": "https://www.unitedhealthgroup.com/newsroom/2026/2026-10-13-uhg-reports-third-quarter-2026-results.html",
      "verifiedAt": "2026-11-01"
    },
    "note": "已发生节点，仅作本月比较基线；未核实精确发布时刻。"
  },
  {
    "id": "jnj-2026-10-13-results",
    "ticker": "JNJ",
    "title": "JNJ 已披露财报 · 2026 Q3",
    "date": "2026-10-13",
    "kind": "earnings",
    "importance": 4,
    "period": "2026 Q3",
    "session": "unknown",
    "source": {
      "name": "JNJ 官方2026-10-13财报",
      "url": "https://investor.jnj.com/investor-news/news-details/2026/Johnson--Johnson-reports-Q3-2026-results-raises-2026-guidance/default.aspx",
      "verifiedAt": "2026-11-01"
    },
    "note": "已发生节点，仅作本月比较基线；未核实精确发布时刻。"
  },
  {
    "id": "mrk-2026-10-29-results",
    "ticker": "MRK",
    "title": "MRK 已披露财报 · 2026 Q3",
    "date": "2026-10-29",
    "kind": "earnings",
    "importance": 4,
    "period": "2026 Q3",
    "session": "unknown",
    "source": {
      "name": "Merck 官方IR 2026-10-29财报入口",
      "url": "https://www.merck.com/investor-relations/",
      "verifiedAt": "2026-11-01"
    },
    "note": "已发生节点，仅作本月比较基线；未核实精确发布时刻。"
  },
  {
    "id": "mar-2026-11-02-earnings",
    "ticker": "MAR",
    "title": "MAR 财报公布 · 2026 Q3",
    "date": "2026-11-02",
    "kind": "earnings",
    "importance": 4,
    "group": "mar-2026-11-02",
    "period": "2026 Q3",
    "session": "before-open",
    "source": {
      "name": "公司官方财报排期或财报原文",
      "url": "https://marriott.gcs-web.com/news-releases/news-release-details/marriott-international-announces-release-date-third-quarter-2026",
      "verifiedAt": "2026-11-01"
    },
    "note": "官方约07:00 ET公布。",
    "time": "07:00"
  },
  {
    "id": "mar-2026-11-02-call",
    "ticker": "MAR",
    "title": "MAR 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-02",
    "kind": "call",
    "importance": 4,
    "group": "mar-2026-11-02",
    "period": "2026 Q3",
    "session": "before-open",
    "source": {
      "name": "公司官方财报排期或财报原文",
      "url": "https://marriott.gcs-web.com/news-releases/news-release-details/marriott-international-announces-release-date-third-quarter-2026",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "08:00"
  },
  {
    "id": "shop-2026-11-03-earnings",
    "ticker": "SHOP",
    "title": "SHOP 财报公布 · 2026 Q3",
    "date": "2026-11-03",
    "kind": "earnings",
    "importance": 4,
    "group": "shop-2026-11-03",
    "period": "2026 Q3",
    "session": "before-open",
    "source": {
      "name": "公司官方财报排期或财报原文",
      "url": "https://www.shopify.com/investors/press-releases/shopify-announce-third-quarter-2026-financial-results",
      "verifiedAt": "2026-11-01"
    },
    "note": ""
  },
  {
    "id": "shop-2026-11-03-call",
    "ticker": "SHOP",
    "title": "SHOP 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-03",
    "kind": "call",
    "importance": 4,
    "group": "shop-2026-11-03",
    "period": "2026 Q3",
    "session": "before-open",
    "source": {
      "name": "公司官方财报排期或财报原文",
      "url": "https://www.shopify.com/investors/press-releases/shopify-announce-third-quarter-2026-financial-results",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "08:30"
  },
  {
    "id": "enb-2026-11-06-earnings",
    "ticker": "ENB",
    "title": "ENB 财报公布 · 2026 Q3",
    "date": "2026-11-06",
    "kind": "earnings",
    "importance": 4,
    "group": "enb-2026-11-06",
    "period": "2026 Q3",
    "session": "before-open",
    "source": {
      "name": "公司官方财报排期或财报原文",
      "url": "https://enbridge.mediaroom.com/2026-10-05-Enbridge-Inc-to-Host-Webcast-to-Discuss-2026-Third-Quarter-Results-on-November-6",
      "verifiedAt": "2026-11-01"
    },
    "note": ""
  },
  {
    "id": "enb-2026-11-06-call",
    "ticker": "ENB",
    "title": "ENB 财报电话会与指引 · 2026 Q3",
    "date": "2026-11-06",
    "kind": "call",
    "importance": 4,
    "group": "enb-2026-11-06",
    "period": "2026 Q3",
    "session": "before-open",
    "source": {
      "name": "公司官方财报排期或财报原文",
      "url": "https://enbridge.mediaroom.com/2026-10-05-Enbridge-Inc-to-Host-Webcast-to-Discuss-2026-Third-Quarter-Results-on-November-6",
      "verifiedAt": "2026-11-01"
    },
    "note": "",
    "time": "09:00"
  },
  {
    "id": "msft-2026-10-28-call",
    "ticker": "MSFT",
    "title": "MSFT 财报电话会与指引 · FY2027 Q1",
    "date": "2026-10-28",
    "time": "17:30",
    "kind": "call",
    "importance": 5,
    "period": "FY2027 Q1",
    "session": "after-close",
    "source": {
      "name": "公司官方财报公告及电话会",
      "url": "https://www.microsoft.com/en-us/Investor/earnings/FY-2027-Q1/press-release-webcast",
      "verifiedAt": "2026-11-01"
    },
    "note": "已发生财报，作为后续行业指引核对基线。"
  },
  {
    "id": "amzn-2026-10-29-call",
    "ticker": "AMZN",
    "title": "AMZN 财报电话会与指引 · 2026 Q3",
    "date": "2026-10-29",
    "time": "17:00",
    "kind": "call",
    "importance": 5,
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "公司官方财报公告及电话会",
      "url": "https://ir.aboutamazon.com/news-release/news-release-details/2026/Amazon-com-to-Webcast-Third-Quarter-2026-Financial-Results-Conference-Call/",
      "verifiedAt": "2026-11-01"
    },
    "note": "已发生财报，作为后续行业指引核对基线。"
  },
  {
    "id": "meta-2026-10-21-call",
    "ticker": "META",
    "title": "META 财报电话会与指引 · 2026 Q3",
    "date": "2026-10-21",
    "time": "16:30",
    "kind": "call",
    "importance": 5,
    "period": "2026 Q3",
    "session": "after-close",
    "source": {
      "name": "公司官方财报公告及电话会",
      "url": "https://investor.atmeta.com/investor-news/press-release-details/2026/Meta-to-Announce-Third-Quarter-2026-Results/default.aspx",
      "verifiedAt": "2026-11-01"
    },
    "note": "已发生财报，作为后续行业指引核对基线。"
  }
] as Spec[]);
SPECS.push(...['2027-01-27','2027-04-28'].map((date,index):Spec=>({id:`asml-${date}-earnings`,ticker:'ASML',title:`ASML 财报公布 · ${index===0?'2026 Q4及全年':'2027 Q1'}`,date,kind:'earnings',importance:5,period:index===0?'2026 Q4及全年':'2027 Q1',session:'unknown',source:src('ASML 官方财务日历及中期报告','https://www.sec.gov/Archives/edgar/data/937966/000162828026048235/statutoryinterimreport20.htm'),note:'公司已确认日期；未核实精确发布分钟，不外推后续季度日期。'})));
function conference(ticker:string,id:string,title:string,start:string,end:string,source:EventSource,note:string){
  for(let day=start;day<=end;day=addCalendarDays(day,1))SPECS.push({ticker,id:`${id}-${day}`,title:`${title} · ${day.slice(5)}`,date:day,source,kind:'activity',importance:2,group:id,note:`官方活动期 ${start}—${end}。${note} 当日主题演讲时刻未单独录入，不把全天日期当作统一发布时刻。`});
}
conference('MSFT','msft-ignite-2026','Microsoft Ignite','2026-11-17','2026-11-20',CORPORATE_SOURCES.ignite,'关注云、AI与企业产品路线图的可核实变化。');
conference('AMZN','amzn-reinvent-2026','AWS re:Invent','2026-11-30','2026-12-04',CORPORATE_SOURCES.reinvent,'关注自研算力、云与AI产品及定价；产品发布不等于已确认订单。');
conference('NVDA','nvda-gtc-2027','NVIDIA GTC 核心大会','2027-03-15','2027-03-18',CORPORATE_SOURCES.gtc,'首页核心大会为15—18日，官方FAQ另含14日扩展活动；具体日程及keynote待进一步确认。');
for(const [date,period] of [['2027-04-13','2027 Q1'],['2027-07-13','2027 Q2'],['2027-10-12','2027 Q3'],['2028-01-13','2027 Q4']]){
  SPECS.push({id:`jpm-${period.replace(' ','-')}-release`,ticker:'JPM',title:`JPM 财报公布 · ${period}`,date,time:'06:45',source:CORPORATE_SOURCES.jpm2027,kind:'earnings',importance:5,group:`jpm-${period}`,note:'公司公告为约06:45 ET；不是电话会开始时间。'});
  SPECS.push({id:`jpm-${period.replace(' ','-')}-call`,ticker:'JPM',title:`JPM 财报电话会 · ${period}`,date,time:'08:30',source:CORPORATE_SOURCES.jpm2027,kind:'call',importance:5,group:`jpm-${period}`});
}
export function corporateEventCluster(event:CalendarEvent):string|undefined {
  const spec=SPECS.find(s=>`corporate-${s.id}`===event.id);return event.corporate?.groupId || (spec?`corporate-${spec.group||spec.id}`:undefined);
}
export function generateCorporateEvents(year:number):CalendarEvent[] {
  return SPECS.filter(s=>s.date.startsWith(`${year}-`)).map<CalendarEvent>(s=>{
    const company=CORPORATE_WATCHLIST.find(c=>c.ticker===s.ticker)!;
    const checks=company.focus;const profile=getCompanyResearch(s.ticker);const activity=s.kind==='activity';const priority=(activity?2:Math.max(profile.marketStars,profile.sectorStars)) as 1|2|3|4|5;
    return {id:`corporate-${s.id}`,ruleId:`corporate-${s.ticker.toLowerCase()}-${s.kind}`,title:s.title,subtitle:`${company.name} · ${s.kind==='activity'?'官方活动':s.kind==='revenue'?'经营数据':'财报与指引'} · 潜在传导：${company.group}`,date:s.date,...(s.time?{time:s.time}:{}),category:'corporate',impact:activity?'low':'high',importance:priority,certainty:'official',source:s.source,symbols:[s.ticker],corporate:{kind:s.kind,scope:activity?'company':profile.scope,marketStars:activity?1:profile.marketStars,sectorStars:activity?2:profile.sectorStars,readThrough:activity?'尚未核实新增量化业绩、订单或资本开支信息，作为一般活动备查。':profile.readThrough,limits:profile.limits,groupId:`corporate-${s.group||s.id}`,period:s.period,session:s.session||(s.time?(s.time<'09:30'?'before-open':s.time>='16:00'?'after-close':'during'):'all-day')},
      description:`${company.role}。${activity?'一般活动：未核实有新的量化指引，默认降为次要备查。':profile.readThrough} 传导边界：${profile.limits} ${s.note||''} ${s.session==='morning'&&!s.time?'官方仅确认晨间，未核实是否在开盘前，不填分钟。':s.session==='before-open'&&!s.time?'官方仅确认盘前，不填虚构时刻。':s.session==='after-close'&&!s.time?'官方仅确认盘后，电话会是独立节点。':''}`,
      stages:{before:{start:addTradingDays(s.date,-3),end:previousTradingDay(s.date),title:'公司事件前 · 预期与基线',description:'事件日期来自官方；提前观察窗口是研究安排，未预设方向。',checks:[`记录${s.ticker}及相关板块的价格、相对强弱和成交基线`,`核对原始公告、财季口径和发布时间；重点：${checks[0]}`]},during:{start:s.date,end:s.date,title:'公司事件当日 · 原文与指引',description:s.kind==='activity'?'区分产品路线图、管理层意向与已确认经营事实。':'分别记录实际值、可比口径、前值和管理层指引，不以“超预期”替代证据。',checks:[...checks,'将事实、管理层前瞻表述和研究推断分别记录']},after:{start:nextTradingDay(s.date),end:addTradingDays(s.date,5),title:'事件后 · 传导验证',description:'完整常规盘数据齐备后，再核对D+1/D+3/D+5反应；数据不足保持待验证。',checks:[`核对${s.ticker}相对SPY与所属板块的反应是否持续`,'对照供应链或需求端后续披露，避免把相关性当作因果','失效条件：日程改期、事实口径变更或后续证据反驳原假设']}}};
  }).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||''));
}
export const CORPORATE_COVERAGE = {verifiedAt:CORPORATE_VERIFIED_AT,note:'财报与指引优先；普通大会默认次要备查。排期为2026-11-01逐条官方核验快照，尚未接入逐公司自动财报排期。未显示日期代表本系统尚未取得已核实排期，不证明公司没有公告。重要性是研究分档，不是市场影响概率。'};

export function isRoutineCorporateActivity(event:CalendarEvent):boolean{return event.category==='corporate'&&event.corporate?.kind==='activity';}
export function corporateSessionLabel(event:CalendarEvent):string {
  if(event.time)return `${event.time} ET`;
  return event.corporate?.session==='morning'?'晨间 · 分钟待核验':event.corporate?.session==='before-open'?'盘前 · 分钟待核验':event.corporate?.session==='after-close'?'盘后 · 分钟待核验':event.corporate?.session==='unknown'?'时刻待核验':'全天活动';
}
export function getMonthlyEarningsResearch(month:string){
  if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))throw new RangeError('研究月份格式无效');
  const number=Number(month.slice(5)),year=Number(month.slice(0,4));
  const confirmed=generateCorporateEvents(year).filter(event=>event.date.startsWith(month)&&!isRoutineCorporateActivity(event));
  const confirmedTickers=new Set(confirmed.map(event=>event.symbols[0]));
  const companies=CORPORATE_WATCHLIST.filter(company=>confirmedTickers.has(company.ticker)||getCompanyResearch(company.ticker).reportingMonths.includes(number));
  const pending=companies.filter(company=>!confirmedTickers.has(company.ticker));
  const kickoff=[1,4,7,10].includes(number),memory=[3,6,9,12].includes(number);
  const names=['全年指引与新财年投入','财报密集交叉验证','存储与企业预算兑现','新季度需求与金融条件','半导体和医药交叉验证','存储价格与年中兑现','年中财报与资本开支','半年趋势的产业链复核','新产品备货与订单兑现','三季报与次年预算','算力、终端与药品指引','错峰财报与跨年验证'];
  const semiconductor={focus:memory?'重点复核MU存储量价、AVGO定制算力与网络、ORCL云合同兑现；结合已披露云厂商资本开支。':kickoff?'先看TSM、ASML需求与订单，再读MSFT/AMZN/GOOGL/META财报中的云需求、资本开支和现金流；建立下一批芯片财报比较基线。':'AMD算力与CPU、ARM授权及版税、QCOM手机汽车、ANET/LITE网络互连分项交叉核对；NVDA后续财报作需求兑现检验。',confirm:'同一需求链至少两家独立公司上调或维持有收入支持的指引，再用事件后1/3/5个完整交易日的行业相对SPY、广度与成交验证。',invalidate:'只有EPS会计性超额、份额转移或单一客户订单；指引下修、毛利恶化、现金流承压，或行业价格反应不跟随时，不能外推全行业。'};
  const healthcare={focus:memory?'本月通常不是覆盖多数药企的集中财报窗口。延续核对GLP-1、肿瘤及疫苗等已披露指引；未公告的新财报留待核验，不为填满月份制造事件。':kickoff?'先读JNJ/MRK/UNH等已披露或待公告的药品、器械和支付端口径，再为NVO/LLY、AMGN/VRTX建立细分比较基线。':'GLP-1看NVO与LLY量价和支付覆盖，生物药看AMGN/VRTX，疫苗看MRNA与PFE，MCK为渠道；IDXX属于兽医，单独观察。',confirm:'量价、患者/处方需求与全年指引在同一细分业务相互印证，再区分XLV大医疗与IBB/XBI生物科技的相对表现。',invalidate:'单品或试验成败不能代表全行业；净价下降、渠道去库、现金消耗、支付限制或指数分化会推翻“医药整体同向”的假设。'};
  return {month,title:names[number-1],summary:`${month} 月度财报研究安排。${confirmedTickers.size}家公司有已核实的财务节点；其余为该月待核验研究名单。${kickoff?'先建立平台、设备、银行和医疗基线。':memory?'重点识别错峰报告与此前指引能否兑现。':'重点做行业内部多家公司交叉验证。'}`,semiconductor,healthcare,companies,confirmed,pending,notes:['月份清单是人工研究计划，参考历史财报节奏，既不是未来日期预测，也未自动完成每月重研。','只有官方确认的精确日期进入日历；未来月份缺少公告时保持待核验。市场/行业星级是编辑研究分档，不是回测概率或实际指数权重。','财报公布与电话会分别保留；同一财季按事件组展示，不重复计算多个催化。','本次研究核验2026-11-01；下周反应尚未发生，行情温度仍以其独立数据日期为准。']};
}
