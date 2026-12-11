"use client";

import { useEffect, useState } from "react";
import { Activity, BookOpen, CheckCircle2, CircleHelp, Clock3, Database, ExternalLink, FlaskConical, ShieldCheck, TriangleAlert } from "lucide-react";
import { getMarketSession } from "../lib/calendar";
import { DATA_COVERAGE } from "../data/official-events";

type ClockProps = { date: string; timezone: string };
type WindowSpec = { time: string; end?: string; name: string; kind: string; observation: string };
const windows: WindowSpec[] = [
  { time: "08:30", name: "宏观数据发布参考", kind: "条件制度时点", observation: "仅在官方日程列明数据时生效。观察国债收益率与美元的同步反应。" },
  { time: "09:30", end: "10:00", name: "开盘区间形成", kind: "制度时点 / 经验窗口", observation: "记录开盘30分钟高低点、成交量和点差，建立当日观察锚点。" },
  { time: "10:30", end: "11:30", name: "趋势与短期期权观察", kind: "经验窗口", observation: "观察关键价位、量价与期权对冲变化。时间段本身不能证明CTA卖盘。" },
  { time: "11:30", name: "欧洲收盘参考", kind: "跨市场时点", observation: "按伦敦16:30换算，欧美夏令时错位期会移动；欧洲各交易所和假期需单独核对。" },
  { time: "12:00", end: "14:00", name: "午盘结构检验", kind: "经验窗口", observation: "记录是否再创新低、市场广度与波动率变化；横盘不代表基本面风险已经解除。" },
  { time: "13:00", name: "国债拍卖参考", kind: "条件制度时点", observation: "仅在财政部确认的对应券种拍卖日生效，核对实际截止时刻与拍卖尾差。" },
  { time: "14:00", end: "14:35", name: "异常成交脉冲观察", kind: "经验窗口", observation: "观察放量急跌与跨篮子同步性。券商追保期限各异，没有统一14:30强平线。" },
  { time: "14:45", end: "15:50", name: "尾盘流量与VWAP检验", kind: "经验窗口", observation: "观察价格是否重回VWAP及量能；回升仅为线索，不能确认卖方已全部退出。" },
  { time: "15:50", end: "16:00", name: "收盘竞价信息观察", kind: "交易所相关时点", observation: "按交易所竞价规则核对失衡数据与发布时点；早收盘日不沿用16:00收盘时钟。" },
];

function zoneParts(date: Date, zone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  return Object.fromEntries(parts.map(part => [part.type, part.value]));
}

function zonedInstant(date: string, time: string, zone = "America/New_York") {
  const base = new Date(`${date}T${time}:00Z`);
  let result = base;
  for (let i = 0; i < 3; i++) {
    const parts = zoneParts(result, zone);
    const represented = new Date(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`);
    result = new Date(result.getTime() + base.getTime() - represented.getTime());
  }
  return result;
}

function formatTime(instant: Date, timezone: string, selectedDate: string) {
  const zone = ["BJT", "北京时间", "Asia/Shanghai"].includes(timezone) ? "Asia/Shanghai" : "America/New_York";
  const parts = zoneParts(instant, zone);
  const localDate = `${parts.year}-${parts.month}-${parts.day}`;
  return `${localDate > selectedDate ? "次日 " : localDate < selectedDate ? "前日 " : ""}${parts.hour}:${parts.minute}`;
}

export function ClockPanel({ date, timezone }: ClockProps) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const timer = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(timer); }, []);
  const current = now ? zoneParts(now, "America/New_York") : null;
  const currentDate = current ? `${current.year}-${current.month}-${current.day}` : "";
  const londonClose = zonedInstant(date, "16:30", "Europe/London");
  const londonParts = zoneParts(londonClose, "America/New_York");
  const session = getMarketSession(date);
  const isClosed = !session.isTradingDay;
  const isEarly = session.earlyClose;
  const sessionClose = zonedInstant(date, session.closeTime);
  return <section className="workspace-panel">
    <div className="panel-header"><div><span className="eyebrow">INTRADAY RESEARCH CLOCK</span><h2>日内研究时钟</h2><p className="muted">{date} · 九段观察流程 · 自动处理美东 / 北京时差</p></div><Clock3 size={24} /></div>
    <div className="notice"><Clock3 size={18} /><span>{isClosed ? `所选日期美股休市（${session.holiday}），以下为研究参考时钟。` : isEarly ? "所选日期13:00 ET提前收盘，下午经验窗口不适用。" : "制度时点需结合当日日程；经验窗口仅用于安排观察，不能推断必然资金行为。"}{current && ` 当前美东 ${current.hour}:${current.minute}。`}</span></div>
    <div className="clock-list">{windows.map((window, index) => {
      const time = index === 3 ? `${londonParts.hour}:${londonParts.minute}` : window.time;
      const instant = index === 3 ? londonClose : zonedInstant(date, time);
      const scheduledEnd = window.end ? zonedInstant(date, window.end) : null;
      const end = scheduledEnd && isEarly && instant < sessionClose && scheduledEnd > sessionClose ? sessionClose : scheduledEnd;
      const elapsed = currentDate === date && now && now >= instant && now < sessionClose && now < (end || new Date(instant.getTime() + 5 * 60000));
      const unavailable = isClosed || instant >= sessionClose;
      return <article className={`clock-row ${elapsed && !unavailable ? "active" : ""}`} key={window.name}>
        <div className="clock-time"><strong>{formatTime(instant, timezone, date)}</strong>{end && <span>— {formatTime(end, timezone, date)}</span>}<small>{["BJT", "北京时间", "Asia/Shanghai"].includes(timezone) ? "北京时间" : "美东时间 ET"}</small></div>
        <div className="clock-node"><span>{String(index + 1).padStart(2, "0")}</span></div>
        <div className="clock-content"><div className="inline-heading"><h3>{window.name}</h3><span className="badge">{window.kind}</span>{unavailable && <span className="badge">参考 / 不适用</span>}</div><p className="muted">{window.observation}</p></div>
      </article>;
    })}</div>
    <p className="muted small">来源：<a href="https://www.nyse.com/markets/hours-calendars" target="_blank" rel="noreferrer">NYSE交易时间</a> · <a href="https://www.londonstockexchange.com/en/resources/faqs/personal-investing" target="_blank" rel="noreferrer">LSE伦敦16:30收盘参考</a>。经验观察窗口来自需求手册，尚未回测；休市与早收盘提示已核对2026年日程。</p>
  </section>;
}

type NumericKey = "qqq" | "rsp" | "vix9d" | "vix" | "gvip" | "spy";
type BooleanKey = "basket" | "pulse" | "vwap";
type ProbeData = Record<NumericKey | BooleanKey, string>;
const emptyProbe: ProbeData = { qqq: "", rsp: "", vix9d: "", vix: "", gvip: "", spy: "", basket: "", pulse: "", vwap: "" };
const numeric = (value: string) => value.trim() !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
const signed = (value: number, digits = 2) => `${value > 0 ? "+" : ""}${value.toFixed(digits)}`;
function NumberField({ label, value, onChange, hint }: { label: string; value: string; onChange: (value: string) => void; hint?: string }) {
  return <label className="field"><span>{label}</span><input type="number" step="any" inputMode="decimal" value={value} onChange={event => onChange(event.target.value)} placeholder="待录入" />{hint && <small>{hint}</small>}</label>;
}

export function ForensicsPanel() {
  const [data, setData] = useState<ProbeData>(emptyProbe);
  const [sampleDate, setSampleDate] = useState("");
  const [sampleSource, setSampleSource] = useState("");
  const value = (key: NumericKey) => numeric(data[key]);
  const [qqq, rsp, vix9d, vix, gvip, spy] = [value("qqq"), value("rsp"), value("vix9d"), value("vix"), value("gvip"), value("spy")];
  const validRatio = vix9d !== null && vix !== null && vix9d > 0 && vix > 0;
  const probes = [
    { title: "指数内部撕裂度", known: qqq !== null && rsp !== null, triggered: qqq !== null && rsp !== null && qqq < -2.5 && rsp >= 0 && rsp - qqq > 2.5, text: qqq !== null && rsp !== null ? `RSP − QQQ = ${signed(rsp - qqq)} 个百分点` : "需QQQ与RSP同一时段涨跌幅", rule: "研究阈值：QQQ < −2.5%，RSP ≥ 0%，差值 > 2.5个百分点。" },
    { title: "拥挤篮子传染线索", known: gvip !== null && spy !== null && data.basket !== "", triggered: gvip !== null && spy !== null && gvip < spy && data.basket === "yes", text: gvip !== null && spy !== null ? `GVIP − SPY = ${signed(gvip - spy)} 个百分点` : "需GVIP / SPY变化与跨篮子同步记录", rule: "研究条件：GVIP弱于SPY，且记录到跨行业篮子同步异动。" },
    { title: "波动率期限结构", known: validRatio, triggered: validRatio && vix9d / vix > 1.15, text: validRatio ? `VIX9D / VIX = ${(vix9d / vix).toFixed(3)}` : "需两个同一时点且大于0的指数值", rule: "研究阈值：VIX9D / VIX > 1.15；仅表示近端风险定价较高。" },
    { title: "脉冲与VWAP交叉检验", known: data.pulse !== "" && data.vwap !== "", triggered: data.pulse === "yes" && data.vwap === "yes", text: data.pulse !== "" && data.vwap !== "" ? `异常脉冲 ${data.pulse === "yes" ? "有" : "无"} · VWAP恢复 ${data.vwap === "yes" ? "有" : "无"}` : "需两项独立的分钟级观察", rule: "研究条件：14:00–14:35 ET量价脉冲与15:00后重回VWAP同时出现。" },
  ];
  const covered = probes.filter(probe => probe.known).length;
  const hits = probes.filter(probe => probe.known && probe.triggered).length;
  const update = (key: keyof ProbeData, next: string) => setData(previous => ({ ...previous, [key]: next }));
  return <section className="workspace-panel">
    <div className="panel-header"><div><span className="eyebrow">MARKET FORENSICS</span><h2>盘面指纹研究</h2><p className="muted">手动录入同一时间的数据，检查四组可观察线索。</p></div><Activity size={24} /></div>
    <p className="muted small">输入在当前页面会话内保留，刷新后重置；需留痕时请转存至事件观察笔记。</p>
    <div className="metrics-grid"><div className="metric"><span>探针覆盖度</span><strong>{covered}/4</strong><small>缺失项保留未知</small></div><div className="metric"><span>已触发线索</span><strong>{hits}</strong><small>非强平概率</small></div><div className="metric"><span>当前结论</span><strong style={{ fontSize: 18 }}>{covered < 4 ? "证据不完整" : hits ? "存在条件线索" : "所设条件未触发"}</strong><small>不能据此确认资金身份</small></div></div>
    <div className="panel"><div className="panel-header"><h3>观测快照</h3><span className="badge">手动录入 · 非实时</span></div><div className="form-grid">
      <label className="field"><span>数据时间（ET）</span><input type="datetime-local" value={sampleDate} onChange={event => setSampleDate(event.target.value)} /></label>
      <label className="field"><span>数据来源</span><input value={sampleSource} onChange={event => setSampleSource(event.target.value)} placeholder="例如：券商行情、观测截图编号" /></label>
      {([ ["qqq", "QQQ 涨跌幅（%）"], ["rsp", "RSP 涨跌幅（%）"], ["gvip", "GVIP 涨跌幅（%）"], ["spy", "SPY 涨跌幅（%）"], ["vix9d", "VIX9D 指数值"], ["vix", "VIX 指数值"] ] as [NumericKey, string][]).map(([key, label]) => <NumberField label={label} value={data[key]} onChange={next => update(key, next)} key={key} />)}
      {([ ["basket", "跨行业篮子同步放量下跌"], ["pulse", "14:00–14:35 ET异常脉冲"], ["vwap", "15:00 ET后放量重回VWAP"] ] as [BooleanKey, string][]).map(([key, label]) => <label className="field" key={key}><span>{label}</span><select value={data[key]} onChange={event => update(key, event.target.value)}><option value="">未观察 / 未知</option><option value="yes">是</option><option value="no">否</option></select></label>)}
    </div><div className="form-actions"><button className="button secondary" onClick={() => { setData(emptyProbe); setSampleDate(""); setSampleSource(""); }}>清空输入</button><span className="muted small">阈值来自需求手册，尚未经过独立回测。</span></div></div>
    <div className="probe-grid">{probes.map((probe, index) => <article className="panel probe-card" key={probe.title}><div className="inline-heading"><span className="probe-index">0{index + 1}</span><h3>{probe.title}</h3><span className={`badge ${!probe.known ? "" : probe.triggered ? "amber" : "green"}`}>{!probe.known ? "未知" : probe.triggered ? "条件触发" : "未触发"}</span></div><p>{probe.text}</p><p className="muted small">{probe.rule}</p></article>)}</div>
    <div className="notice"><CircleHelp size={18} /><span>这些现象也可能由盈利预期、利率或行业新闻引起。即使4项同时出现，也不能证明某机构强平，不能排除系统性风险。{(!sampleDate || !sampleSource) && " 当前快照尚缺时间或来源，追溯信息不完整。"}</span></div>
  </section>;
}

export function RiskPanel() {
  const [tool, setTool] = useState("options");
  const [dte, setDte] = useState("");
  const [delta, setDelta] = useState("");
  const [iv, setIv] = useState("");
  const [spot, setSpot] = useState("");
  const [call, setCall] = useState("");
  const [put, setPut] = useState("");
  const [dayOne, setDayOne] = useState("3");
  const [dayTwo, setDayTwo] = useState("-3");
  const [leverage, setLeverage] = useState("2");
  const [reference, setReference] = useState("");
  const spotValue = numeric(spot), referenceValue = numeric(reference);
  const dteValue = numeric(dte), deltaValue = numeric(delta), ivValue = numeric(iv), callValue = numeric(call), putValue = numeric(put);
  const straddleValid = spotValue !== null && spotValue > 0 && callValue !== null && callValue >= 0 && putValue !== null && putValue >= 0;
  const move = straddleValid ? callValue + putValue : null;
  const first = numeric(dayOne), second = numeric(dayTwo), multiple = Number(leverage);
  const pathValid = first !== null && second !== null && first > -100 && second > -100 && 1 + multiple * first / 100 > 0 && 1 + multiple * second / 100 > 0;
  const underlying = pathValid ? ((1 + first / 100) * (1 + second / 100) - 1) * 100 : null;
  const fund = pathValid ? ((1 + multiple * first / 100) * (1 + multiple * second / 100) - 1) * 100 : null;
  const hasOptionInput = dteValue !== null || deltaValue !== null || ivValue !== null;
  const invalidOption = (dteValue !== null && (dteValue < 0 || !Number.isInteger(dteValue))) || (deltaValue !== null && Math.abs(deltaValue) > 1);
  return <section className="workspace-panel">
    <div className="panel-header"><div><span className="eyebrow">INSTRUMENT RISK LAB</span><h2>工具风险实验室</h2><p className="muted">把期权和杠杆路径转成可检查的计算，不生成买卖指令。</p></div><ShieldCheck size={24} /></div>
    <div className="segmented" role="group" aria-label="研究工具">{[["stock", "正股"], ["options", "单腿期权"], ["leveraged", "杠杆ETF"]].map(([key, name]) => <button className={tool === key ? "active" : ""} onClick={() => setTool(key)} key={key}>{name}</button>)}</div>
    {tool === "options" && <><div className="two-column"><div className="panel"><h3>合约条件检查</h3><p className="muted small">阈值为需求手册中的研究参数，适用性待验证。</p><div className="form-grid"><NumberField label="距到期天数 DTE" value={dte} onChange={setDte} hint="非负整数，自然日" /><NumberField label="Delta" value={delta} onChange={setDelta} hint="−1 至 +1" /><NumberField label="情景IV变化（百分点）" value={iv} onChange={setIv} hint="例如 −10：IV从40%降至30%" /></div><div className="risk-results">
      {!hasOptionInput && <div className="empty-state"><CircleHelp size={24} /><p>录入合约数据后展示风险条件</p></div>}
      {invalidOption && <p className="notice">DTE须为非负整数，Delta须在−1至+1之间。</p>}
      {dteValue !== null && dteValue >= 0 && Number.isInteger(dteValue) && <p><span className={`badge ${dteValue < 14 ? "amber" : ""}`}>{dteValue < 14 ? "短到期暴露" : "已录入"}</span> {dteValue < 14 ? "DTE < 14，时间衰减与临近到期风险需要单独审视。" : `DTE ${dteValue}天；期限本身不代表合约安全。`}</p>}
      {deltaValue !== null && Math.abs(deltaValue) <= 1 && <p>当前 |Delta| = {Math.abs(deltaValue).toFixed(2)}；Delta会随价格、时间和波动率变化。</p>}
      {ivValue !== null && <p><span className={`badge ${ivValue < 0 ? "amber" : ""}`}>{ivValue < 0 ? "IV收缩情景" : "IV情景"}</span> {signed(ivValue)}个百分点；缺少Vega与估值模型，不能据此计算期权损益。</p>}
    </div></div><div className="panel"><h3>平值跨式成本幅度</h3><p className="muted small">使用同一到期日、同一行权价的看涨和看跌中间价，每股报价。</p><div className="form-grid"><NumberField label="标的现价（美元）" value={spot} onChange={setSpot} /><NumberField label="ATM Call权利金（美元/股）" value={call} onChange={setCall} /><NumberField label="ATM Put权利金（美元/股）" value={put} onChange={setPut} /></div>{straddleValid && move !== null ? <div className="metric"><span>跨式成本 / 标的现价</span><strong>±{(move / spotValue * 100).toFixed(2)}%</strong><small>成本幅度 ${move.toFixed(2)} · 参考边界 ${Math.max(0, spotValue - move).toFixed(2)} – ${(spotValue + move).toFixed(2)}</small></div> : <div className="empty-state"><FlaskConical size={24} /><p>待录入正现价及非负权利金</p></div>}<p className="muted small">这是价格成本近似，不是方向预测、标准差或保证覆盖区间；未含费率、价差和行权差异。</p></div></div></>}
    {tool === "leveraged" && <div className="panel"><div className="panel-header"><div><h3>两日每日重置路径</h3><p className="muted">基准初值100，理想化每日固定杠杆，不含费用和跟踪误差。</p></div><FlaskConical size={22} /></div><div className="form-grid"><NumberField label="第一日标的变化（%）" value={dayOne} onChange={setDayOne} /><NumberField label="第二日标的变化（%）" value={dayTwo} onChange={setDayTwo} /><label className="field"><span>每日目标倍数</span><select value={leverage} onChange={event => setLeverage(event.target.value)}><option value="2">2倍</option><option value="3">3倍</option></select></label></div>{pathValid && underlying !== null && fund !== null ? <><div className="metrics-grid"><div className="metric"><span>标的两日复合变化</span><strong>{signed(underlying)}%</strong><small>终值 {(100 + underlying).toFixed(2)}</small></div><div className="metric"><span>{multiple}倍ETF每日重置</span><strong>{signed(fund)}%</strong><small>终值 {(100 + fund).toFixed(2)}</small></div><div className="metric"><span>相对简单倍数的偏离</span><strong>{signed(fund - multiple * underlying)}</strong><small>个百分点，方向由路径决定</small></div></div><p className="muted small">计算：100 × (1 + {multiple} × 第一日收益率) × (1 + {multiple} × 第二日收益率)。两日累计表现不等于标的累计表现的简单倍数。</p></> : <div className="notice"><TriangleAlert size={18} /><span>请输入完整收益率；标的或杠杆单日终值≤0时，本简化模型不适用，不能外推负净值。</span></div>}<a className="source-link" target="_blank" rel="noreferrer" href="https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-alerts/sec">SEC：每日重置与复利路径说明 <ExternalLink size={14} /></a></div>}
    {tool === "stock" && <div className="two-column"><div className="panel"><h3>价格变动与修复幅度</h3><div className="form-grid"><NumberField label="参考价格（美元）" value={reference} onChange={setReference} /><NumberField label="当前或情景价格（美元）" value={spot} onChange={setSpot} /></div>{referenceValue !== null && referenceValue > 0 && spotValue !== null && spotValue > 0 ? <div className="metrics-grid"><div className="metric"><span>相对参考价变化</span><strong>{signed((spotValue / referenceValue - 1) * 100)}%</strong></div><div className="metric"><span>返回参考价所需变化</span><strong>{signed((referenceValue / spotValue - 1) * 100)}%</strong></div></div> : <div className="empty-state">输入两个正数价格后计算</div>}</div><div className="panel"><h3>基本面核验清单</h3><p className="muted">价格变化不替代研究，以下信息尚未连接数据源。</p>{["信贷与现金流：评级、净债务、FCF和融资到期", "资本开支与订单：订单口径、履约期和毛利变化", "供给与催化：解禁、Form 4、财报或临床事件"].map(item => <p className="check-row" key={item}><CircleHelp size={17} /><span>{item}</span><span className="badge">待核验</span></p>)}</div></div>}
    <div className="notice"><BookOpen size={18} /><span>所有计算均基于当前手动输入；未连接券商、订单或用户持仓。输入在当前页面会话内保留，刷新后重置；需留痕时请转存至事件观察笔记。</span></div>
  </section>;
}

const sourceGroups = [
  { title: "公开日程与制度", status: "静态核验 / 规则推算", items: [
    ["Federal Reserve", "FOMC官方会议日程", "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"],
    ["BLS", "CPI、就业报告发布日程", "https://www.bls.gov/schedule/"],
    ["Cboe", "期权到期与VIX结算规则", "https://www.cboe.com/tradable_products/vix/vix_options/specifications/"],
    ["NYSE", "交易假日与早收盘", "https://www.nyse.com/markets/hours-calendars"],
    ["US Treasury", "季度再融资公告", "https://home.treasury.gov/policy-issues/financing-the-government/quarterly-refunding"],
    ["FTSE Russell", "2026年6月、12月重构", "https://www.lseg.com/en/ftse-russell/russell-reconstitution"],
  ] },
  { title: "行情与研究数据", status: "API未接入", items: [
    ["FRED", "TGA、逆回购、准备金与信用利差", "https://fred.stlouisfed.org/"],
    ["Cboe / 授权服务商", "VIX期限结构、期权链与GEX", "https://www.cboe.com/market_data_services/"],
    ["SEC EDGAR", "10-K / 10-Q / Form 4 / S-1", "https://www.sec.gov/edgar/search/"],
    ["FINRA TRACE", "企业债成交与信用研究", "https://www.finra.org/filing-reporting/trace"],
    ["ClinicalTrials.gov", "临床试验状态与预估完成日期", "https://clinicaltrials.gov/"],
  ] },
];

export function SourcesPanel() {
  return <section className="workspace-panel"><div className="panel-header"><div><span className="eyebrow">DATA & METHODOLOGY</span><h2>数据与规则依据</h2><p className="muted">核验日期 {DATA_COVERAGE.snapshot} · 来源更新后，日程仍可能调整。</p></div><Database size={24} /></div>
    <div className="metrics-grid"><div className="metric"><span>公开日程</span><strong style={{ fontSize: 19 }}>已核验快照</strong><small>逐条来源见事件详情</small></div><div className="metric"><span>实时行情 / 期权</span><strong style={{ fontSize: 19 }}>未接入</strong><small>不生成实时市场判断</small></div><div className="metric"><span>机构行为窗口</span><strong style={{ fontSize: 19 }}>模型假设</strong><small>研究框架，尚未回测</small></div></div>
    <div className="panel"><div className="panel-header"><h3>日程覆盖范围</h3><span className="badge">缺失日期不外推</span></div><div className="source-list">{([["交易日历", DATA_COVERAGE.tradingCalendar], ["宏观事件", DATA_COVERAGE.macro], ["机构周期", DATA_COVERAGE.institutional], ["实时数据", DATA_COVERAGE.live]] as const).map(([label, description]) => <div className="source-row" key={label}><div><strong>{label}</strong><span className="muted">{description}</span></div></div>)}</div></div>
    <div className="two-column">{sourceGroups.map(group => <div className="panel" key={group.title}><div className="panel-header"><h3>{group.title}</h3><span className="badge">{group.status}</span></div><div className="source-list">{group.items.map(([name, purpose, url]) => <a className="source-row" key={name} href={url} target="_blank" rel="noreferrer"><div><strong>{name}</strong><span className="muted">{purpose}</span></div><ExternalLink size={16} /></a>)}</div></div>)}</div>
    <div className="panel"><div className="panel-header"><h3>需求手册的事实校准</h3><span className="badge">规则版本 1.0</span></div><div className="correction-list">
      <div><CheckCircle2 size={19} /><div><h4>资本利得税务统计期 ≠ 所有基金财年</h4><p className="muted">IRC §4982一般资本利得分配口径为98.2%，存在特殊选择规则；10月31日口径不能证明11月1日抛压归零。</p><a className="source-link" href="https://www.irs.gov/irb/2018-39_IRB" target="_blank" rel="noreferrer">IRS原文 <ExternalLink size={13} /></a></div></div>
      <div><CheckCircle2 size={19} /><div><h4>Russell重构采用2026年实际日程</h4><p className="muted">2026年为6月和12月两次调整。12月11日收盘生效，11月13日起公布初步名单，不能沿用每年仅一次的旧规则。</p><a className="source-link" href="https://www.lseg.com/en/ftse-russell/russell-reconstitution" target="_blank" rel="noreferrer">FTSE Russell日程 <ExternalLink size={13} /></a></div></div>
      <div><CircleHelp size={19} /><div><h4>企业回购需逐公司确认</h4><p className="muted">回购静默期取决于公司政策和既有计划。不能由财报季推导全部公司统一停止回购，也不能推导确定的市场抛压。</p><a className="source-link" href="https://www.sec.gov/Archives/edgar/data/831001/000083100125000067/citi-exh1903x12312024.htm" target="_blank" rel="noreferrer">公司申报政策示例 <ExternalLink size={13} /></a></div></div>
      <div><CircleHelp size={19} /><div><h4>概率与盘面归因保留待验证</h4><p className="muted">三巫日次周跌幅概率、FOMC反转概率、固定强平时刻等未附可复核样本，未写入确定性信号。手册个股价格和操作示例未导入为实时价格或用户持仓。</p></div></div>
    </div></div>
    <div className="notice"><Database size={18} /><span>当前版本为机构周期研究日历。公开日程为核验快照；盘面、风险计算使用手动输入；尚未配置API自动同步、后台推送或交易执行。</span></div>
  </section>;
}
