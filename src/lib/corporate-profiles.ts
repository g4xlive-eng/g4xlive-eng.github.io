export type ResearchStars=1|2|3|4|5;
export interface CompanyResearch {marketStars:ResearchStars;sectorStars:ResearchStars;scope:'market'|'sector'|'company';readThrough:string;limits:string;reportingMonths:number[]}
const quarterly=[1,2,4,5,7,8,10,11], late=[2,5,8,11], banks=[1,4,7,10], offCycle=[3,6,9,12];
// These are editorial research windows, including boundary months. They are
// deliberately never used to generate calendar dates or upcoming report facts.
const profiles:Record<string,CompanyResearch>={};
function add(tickers:string[],marketStars:ResearchStars,sectorStars:ResearchStars,scope:CompanyResearch['scope'],reportingMonths:number[],readThrough:string,limits:string){for(const ticker of tickers)profiles[ticker]={marketStars,sectorStars,scope,reportingMonths,readThrough,limits};}
add(['MSFT','AMZN','GOOGL','META'],5,5,'market',quarterly,'财报中的云需求、资本开支、订单与现金流，连接下游算力需求和上游芯片/网络投入。','平台自身盈利与供应商受益方向可能相反；投入增加须核对交付、利用率和现金流，普通发布会不等于财务指引。');
add(['NVDA'],5,5,'market',late,'数据中心收入、下一季指引和毛利率，与云厂商需求、交付及供应链数据交叉核对。','增长可能已被定价；份额转移和交付集中不能直接代表全部半导体，须看同业与行业相对表现。');
add(['AMD'],3,5,'sector',late,'Instinct与EPYC收入/指引验证算力与服务器CPU需求；与ANET/LITE的网络、光互连订单互证。','AMD增长可能是份额变化；CPU、GPU、PC和游戏需分开，不能由单份财报锁定整周走势。');
add(['ANET'],3,5,'sector',late,'AI以太网、高速交换与云客户订单兑现，为算力资本开支提供网络侧交叉证据。','客户集中度和交付节奏会扭曲单季增速；网络订单不等于GPU供应商的利润。');
add(['LITE'],2,5,'sector',late,'光互连收入、交付能力与下一季指引，验证网络升级是否落到实际需求。','只代表光通信细分；产能约束、份额与产品结构不能外推全部半导体。');
add(['ARM'],2,4,'sector',late,'拆分授权与版税，观察芯片IP采用、手机与数据中心架构渗透。','大额授权合同会造成季度波动；不能把License增长直接当作终端出货或服务器总需求。');
add(['QCOM'],2,4,'sector',late,'手机、汽车、IoT分部与授权业务分别核对，与苹果终端和渠道口径比较。','手机和汽车周期不能替代AI服务器周期，客户产品周期和授权因素需独立解释。');
add(['AAPL'],5,4,'market',quarterly,'产品收入、地区与渠道、假日季指引和元件成本，用作终端需求及指数盈利观察锚。','手机供应链读穿不能替代数据中心需求；收入、价格、汇率及产品组合必须拆分。');
add(['TSM'],4,5,'sector',[1,2,3,4,5,6,7,8,9,10,11,12],'季报的先进制程、封装与资本开支，结合月营收检验订单和交付；每月列入经营数据研究。','月营收不含完整利润和客户结构，汇率及工作日可能影响同比；不把月营收当作季度财报。');
add(['ASML'],3,5,'sector',banks,'订单、积压与客户投资计划验证半导体设备和扩产意向。','订单集中、取消及地区限制会扭曲当季读数，不等于下周芯片销售。');
add(['MU'],3,5,'sector',offCycle,'DRAM/NAND/HBM量价、库存、毛利和资本开支验证存储供需。','HBM与普通存储可分化，供给约束和周期涨价不等于全行业需求同步。');
add(['AVGO'],4,5,'sector',offCycle,'定制加速器、网络收入与客户订单，和云厂商资本开支及软件现金流交叉验证。','芯片和软件分部必须拆开；单一大客户或项目不能代表所有AI供应商。');
add(['ORCL'],3,4,'sector',offCycle,'云收入、履约义务、资本开支与现金流，检验企业AI订单的实际兑现。','积压合同不是当期收入，融资、客户集中和交付时间须独立核实。');
add(['CRM','NET','PLTR'],2,4,'sector',quarterly,'实际收入、留存/订单、现金流与下一季指引验证企业软件和AI商业化。','产品采用与合同不能直接等于收入；PLTR不属于半导体，NET不等于超大云资本开支。');
add(['ETN'],2,4,'sector',quarterly,'电气订单、积压与交付，交叉验证数据中心供电投入及工业需求。','数据中心订单只是业务一部分，交付限制和工业周期必须拆开。');
add(['NVO','LLY'],3,5,'sector',quarterly,'GLP-1看销量、净价、支付覆盖、产能与全年指引；两家同类业务交叉比较。','GLP-1不代表整个医药；减重药份额、净价和渠道变化可能相互抵消。');
add(['PFE','JNJ','MRK'],3,4,'sector',quarterly,'分产品与治疗领域看量价、肿瘤/疫苗及全年指引，并剔除并购、诉讼和税项。','业务组合、专利与一次性项目差异很大，不能由EPS超额外推整个医药周期。');
add(['AMGN'],2,5,'sector',quarterly,'核心药物销量、净价与全年指引，并把管线证据、研发支出和商业化分开。','产品结构及并购影响须拆分；单一临床项目不能代表整个生物科技。');
add(['VRTX'],2,4,'company',quarterly,'囊性纤维化商业化、管线、现金流和下一阶段费用，观察创新药兑现质量。','业务集中，主要是公司及相关细分线索；不直接代表GLP-1、疫苗或整体医药。');
add(['MRNA'],1,4,'sector',quarterly,'疫苗需求、库存、现金消耗和有证据的管线里程碑。','疫苗季节性与试验结果不能外推整个药业；收入和现金储备须分别看。');
add(['MCK'],2,3,'sector',quarterly,'药品分销量、渠道与利润口径，作为药品需求和供应端的辅助证据。','渠道收入不等于制药公司利润；业务结构和药价影响需拆分。');
add(['IDXX'],1,3,'company',quarterly,'兽医诊断设备、耗材和就诊需求。','兽医诊断不代表人用药、生物科技或GLP-1趋势，单独列示。');
add(['UNH'],3,4,'sector',banks,'医疗费用率、支付端和保险指引，为医疗服务需求提供独立比较。','支付端成本增加不等于药企普遍受益，监管和保险定价需单独看。');
add(['JPM','BAC','GS'],4,5,'sector',banks,'利息收入、信用成本、存款和资本市场活动，核对融资与信用条件。','银行业务结构和会计因素不同，不能据单家财报代表宏观或所有股票方向。');
add(['WMT','COST','HD','MAR','SHOP'],2,4,'sector',quarterly,'销售量价、客流/订单、库存和全年指引，交叉观察消费、住房及出行需求。','客户群与商品结构差异大，价格带迁移不等于消费总体同步；COST月销售与季报分开。');
add(['TSLA'],5,5,'market',quarterly,'季度交付与汽车毛利率、能源储能增速、资本开支与自由现金流，以及 FSD / Robotaxi 监管准入与商业化里程碑。','汽车需求周期与自动驾驶/机器人远期期权估值须分开核验；单一合作或重组传闻须以 SEC 8-K 原文为准。');
add(['ANT'],5,5,'market',quarterly,'企业级 Claude API 与席位 ARR 增速、毛利率与推理成本曲线、云平台算力分成协议，以及上市后锁定期与高管公开市场增持。','前沿大模型训练资本开支与折旧巨大，须区分模型能力发布与已确认企业订阅收入；关注长期利益信托治理条款。');
add(['SPCX'],5,5,'market',quarterly,'Starlink 活跃用户与自由现金流、商业发射频次与星舰 (Starship) 入轨审批、AI 算力中心资本租赁承诺及国防航天订单。','重资产发射与算力租赁资本开支强度极高，需将 FAA/FCC 许可节点、卫星直连商业化与表外租赁负债分开核验。');
add(['TM'],3,4,'sector',quarterly,'销量、定价、汽车毛利和现金流，观察汽车需求与资本开支。','产品周期、汇率、信用及新业务估值须分开，不作为全市场方向代理。');
add(['ENB'],1,3,'sector',quarterly,'管道吞吐、现金流、资本开支和杠杆，观察能源基础设施。','管道收费和融资结构不同于油气生产，不等于油价或整个能源股走势。');
profiles.COST={...profiles.COST,reportingMonths:[3,5,9,12]};
for(const ticker of ['WMT','HD','MAR','SHOP'])profiles[ticker]={...profiles[ticker],reportingMonths:late};
profiles.CRM={...profiles.CRM,reportingMonths:[2,3,5,6,8,9,11,12]};
profiles.TM={...profiles.TM,limits:profiles.TM.limits+' 已核实官方日本当地2026-11-05日期，纽约时刻/日期转换待核验，本条未硬填ET日历。'};
export function getCompanyResearch(ticker:string):CompanyResearch{return profiles[ticker]||{marketStars:1,sectorStars:3,scope:'company',reportingMonths:quarterly,readThrough:'以实际披露的收入、现金流和指引核对经营变化。',limits:'缺少可比同业和当前市场定价证据，不外推行业或大盘方向。'};}
