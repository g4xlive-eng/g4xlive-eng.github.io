'use client';

import {useEffect,useMemo,useState} from 'react';
import {ArrowDown,ArrowLeft,ArrowRight,ArrowUp,ArrowUpDown,CalendarDays,ChartNoAxesCombined,ChevronRight,Database,ExternalLink,RefreshCw,Search,ShieldAlert,Thermometer} from 'lucide-react';
import type {CloudTemperatureSector,CloudTemperatureSnapshot,CloudTemperatureStock,ResearchDimension,TemperatureHistory} from '@/research/temperature/types';
import {cloudSnapshotFreshness,dimensionExpired,filterTemperatureStocks,isCloudTemperatureSnapshot,number,pct,validTemperatureHistory,type TemperatureSort} from '@/research/temperature/model';
import {describePendulum,temperatureBand,type PendulumWindow} from '@/research/temperature/pendulum';
import {TECHNICAL_SCORE_FACTORS} from '@/research/temperature/score-factors';
import './cloud-temperature-research.css';

export interface CloudTemperatureResearchProps {
  initialTicker?:string|null;
  onSelectTicker?:(ticker:string)=>void;
  onOpenCalendar?:(ticker:string)=>void;
  onOpenReview?:(ticker:string)=>void;
  snapshotUrl?:string;
}
const dimensionLabels={fundamentals:'基本面',expectations:'预期方向',crowding:'拥挤度',relativeStrength:'相对强弱',eventResponse:'事件响应',priceReward:'价格与赔率'} as const;
const stages=['冰冻','融冰','升温','趋势','过热','降温'];
const directionLabel={up:'升温',down:'降温',flat:'稳定'};
let cachedSnapshot:CloudTemperatureSnapshot|null=null;

function Score({value,large=false}:{value:number|null;large?:boolean}) {
  const band=temperatureBand(value);
  return <div className={`ctr-score ${large?'large':''}`} data-band={band}><strong>{number(value,1)}</strong><span>/100 · {band}</span></div>;
}
function Direction({stock}:{stock:Pick<CloudTemperatureStock,'direction'|'previousTemperature'>}) {
  if(stock.previousTemperature==null)return <span className="ctr-tag muted">前值缺失</span>;
  const Icon=stock.direction==='up'?ArrowUp:stock.direction==='down'?ArrowDown:ArrowRight;
  return <span className={`ctr-direction ${stock.direction}`}><Icon size={16}/>{directionLabel[stock.direction]}</span>;
}
function Risk({stock}:{stock:Pick<CloudTemperatureStock,'riskGate'|'riskVerification'>}) {
  const pending=stock.riskVerification!=='verified'&&stock.riskGate!=='red';
  return <span className={`ctr-tag risk-${pending?'pending':stock.riskGate}`}>{pending?'风险待核验':stock.riskGate==='red'?'红色风险':stock.riskGate==='yellow'?'黄色风险':'已核验绿色'}</span>;
}
function TemperatureLine({history,asOf,score,sessions=20,notice}:{history?:TemperatureHistory;asOf:string;score:number|null;sessions?:PendulumWindow;notice?:string}) {
  const described=describePendulum(history?.points??[],sessions);
  const data=described.points;
  const left=48,right=822,top=18,bottom=175;
  const x=(i:number)=>left+(data.length<=1?0:i/(data.length-1)*(right-left));
  const y=(v:number)=>bottom-v/100*(bottom-top);
  const paths:string[]=[];let active='';
  data.forEach((p,i)=>{if(p.score==null){if(active)paths.push(active);active='';}else active+=`${active?' L':'M'}${x(i)},${y(p.score)}`;});if(active)paths.push(active);
  return <div className="ctr-history">
    <div className="ctr-history-title"><strong>{described.label}</strong><span>{described.coverageNote}{described.delta==null?'':` · 区间温差 ${described.delta>0?'+':''}${number(described.delta,1)}`}</span></div>
    {data.length>1?<svg className="ctr-history-chart" viewBox="0 0 850 213" role="img" aria-label={`${asOf} 截至的${sessions}交易日温度历史；${described.coverageNote}，${described.label}`}>
      {[0,20,40,60,80,100].map(v=><g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} className="ctr-chart-grid"/><text x={left-10} y={y(v)+5} textAnchor="end">{v}</text></g>)}
      {paths.map((d,i)=><path key={i} d={d} fill="none" className="ctr-chart-path"/>)}
      {data.map((p,i)=>p.score==null?null:<circle key={p.date} cx={x(i)} cy={y(p.score)} r={i===data.length-1?5:2.3} className="ctr-chart-point"/>)}
      <text x={left} y={205}>{data[0]?.date}</text><text x={right} y={205} textAnchor="end">{data.at(-1)?.date}</text>
    </svg>:<p className="ctr-empty">{notice||'缺少可核验的历史序列；不以0分补齐，也不连接缺测日期。'}</p>}
    <p className="ctr-footnote">截至 {asOf} · 当前分数 {number(score,1)}。{history?.note||notice||'历史来源或评分版本不完整，历史摆动保持未知。'}</p>
    {history&&<p className="ctr-footnote">模型版本 {history.scoringVersion} · {history.method==='recomputed'?'按现行规则回算':'已归档历史'} · 来源 {history.source}</p>}
  </div>;
}
function WindowPicker({value,onChange}:{value:PendulumWindow;onChange:(n:PendulumWindow)=>void}) {
  return <div className="ctr-segment" role="group" aria-label="温度历史比较周期">{([5,20] as const).map(n=><button key={n} aria-pressed={value===n} onClick={()=>onChange(n)}>{n}交易日</button>)}</div>;
}
function ResearchEvidence({label,value}:{label:string;value:ResearchDimension}) {
  const expired=dimensionExpired(value);
  return <details className="ctr-research-dimension"><summary><span>{label}</span><strong>{expired?'待重新核验':value.state}</strong><span className="ctr-tag muted">{expired?'历史证据':value.methodology}</span></summary>
    <div><p className="ctr-footnote">资料截至 {value.asOf||'未知'} · 置信度 {expired?'低':value.confidence}{value.verifiedAt&&` · 复核 ${value.verifiedAt}`}{value.validUntil&&` · 复核期限 ${value.validUntil}`}</p>
      <ul>{value.evidence.map((text,i)=><li key={i}>{text}</li>)}</ul>
      <div className="ctr-source-links">{value.source.map((source,i)=>/^https?:\/\//.test(source)?<a key={i} href={source} target="_blank" rel="noreferrer">原始来源 <ExternalLink size={13}/></a>:<span key={i}>{source}</span>)}</div>
    </div>
  </details>;
}
function ScoreMethodology({stock}:{stock:CloudTemperatureStock}) {
  const breakdown=stock.scoreBreakdown;
  return <section className="ctr-section" aria-label="温度计算明细"><div className="ctr-section-heading"><h2>五因子温度计算明细</h2><span>仅价格、成交与相对强弱</span></div>
    <p>原有评分按同一版本迁移，未将温度换算成重要性星级。缺项不填50分；有效分项按可用权重归一。</p>
    {breakdown?<><p className="ctr-footnote">名义权重覆盖 {number(breakdown.availableWeight*100,1)}% · 原始总分 {number(breakdown.score,3)} · 明细因显示位数可能与取整分数略有差异</p>
      <div className="ctr-table-scroll"><table className="ctr-factor-table"><thead><tr><th>因子与公式</th><th>原始输入</th><th>分项分数</th><th>有效权重</th><th>贡献分</th></tr></thead><tbody>{TECHNICAL_SCORE_FACTORS.map(def=>{const factor=breakdown.factors.find(f=>f.id===def.id);return <tr key={def.id}><td><strong>{def.label}</strong><small>{def.formula}</small></td><td>{def.inputs.map(input=><small key={input.key}>{input.label}：{number(factor?.rawInputs[input.key],input.key==='weekDirection'?0:3)}{factor?.rawInputs[input.key]!=null?input.suffix:''}</small>)}</td><td>{number(factor?.normalizedScore,2)}</td><td>{number((factor?.effectiveWeight??0)*100,1)}%</td><td>{number(factor?.weightedContribution,2)}</td></tr>})}</tbody></table></div>
      {!!breakdown.missingFactorIds.length&&<p className="ctr-warning">缺少分项：{breakdown.missingFactorIds.map(id=>TECHNICAL_SCORE_FACTORS.find(d=>d.id===id)?.label||id).join('、')}。</p>}</>:<p className="ctr-empty">该快照未保存分项明细，不能从总分反推原始输入。</p>}
    <p className="ctr-footnote">这项温度不是 RSI、机会评级或上涨概率。权重与升降温阈值沿用原工程模型，历史摆动不证明未来方向。</p>
  </section>;
}
function StockDetail({stock,snapshot,onBack,onOpenCalendar,onOpenReview,onSelectPeer}:{stock:CloudTemperatureStock;snapshot:CloudTemperatureSnapshot;onBack:()=>void;onOpenCalendar?:(ticker:string)=>void;onOpenReview?:(ticker:string)=>void;onSelectPeer:(ticker:string)=>void}) {
  const [sessions,setSessions]=useState<PendulumWindow>(20);
  const [expandedFormula,setExpandedFormula]=useState(false);
  const failure=snapshot.failures.find(f=>f.ticker===stock.ticker);
  const history=validTemperatureHistory(stock.history,stock.asOf,snapshot.scoringVersion,!!failure);
  const peers=snapshot.stocks.filter(s=>s.sectorId===stock.sectorId&&s.ticker!==stock.ticker);
  return <div className="ctr-stock-detail">
    <header className="ctr-stock-heading"><button className="ctr-text-button" onClick={onBack}><ArrowLeft size={19}/>返回温度雷达</button><div className="ctr-stock-title"><h1>{stock.ticker} <span>{stock.name}</span></h1><Risk stock={stock}/></div><p>{stock.sectorName} · {stock.assetType} · 行情截至 {stock.asOf} · {stock.scanScope==='active'?'日常扫描':stock.scanScope==='reference'?'参考资产':'仅手动研究'}</p></header>
    {failure&&<p className="ctr-warning"><ShieldAlert size={18}/>本次采集失败，保留历史数据：{failure.reason}。旧记录不代表更新成功。</p>}
    <div className="ctr-stock-columns"><section className="ctr-section ctr-technical-overview"><div className="ctr-section-heading"><h2>行情温度与历史</h2><WindowPicker value={sessions} onChange={setSessions}/></div>
      <div className="ctr-score-summary"><Score value={stock.temperature} large/><div><Direction stock={stock}/><span className="ctr-tag">{stock.stage}</span><p>{stock.stageNote||stock.reasons[0]}</p><small>前值 {number(stock.previousTemperature,1)} · 温差 {stock.temperature==null||stock.previousTemperature==null?'—':`${stock.temperature-stock.previousTemperature>0?'+':''}${number(stock.temperature-stock.previousTemperature,1)}`}</small></div></div>
      <TemperatureLine history={history} asOf={stock.asOf} score={stock.temperature} sessions={sessions} notice={failure?'本次行情采集失败，历史摆动不沿用为当前验证结论。':stock.historyNotice}/>
      <dl className="ctr-quote-facts"><div><dt>历史常规盘价格</dt><dd>{number(stock.price,stock.price>=100?2:3)}</dd></div><div><dt>单日</dt><dd>{pct(stock.dayReturn)}</dd></div><div><dt>五日</dt><dd>{pct(stock.weekReturn)}</dd></div><div><dt>二十日</dt><dd>{pct(stock.monthReturn)}</dd></div><div><dt>相对 SPY 五日</dt><dd>{pct(stock.relativeWeek)}</dd></div><div><dt>成交量比</dt><dd>{number(stock.volumeRatio,2)}</dd></div></dl>
    </section><aside className="ctr-section ctr-risk-panel"><h2>独立研究与风险边界</h2><Risk stock={stock}/><ul>{(stock.riskReasons||['债务、稀释、监管与事件风险仍需核验。']).map((s,i)=><li key={i}>{s}</li>)}</ul><div className="ctr-opportunity"><strong>机会等级：未计算</strong><p>温度高低仅描述价格状态；基本面、预期、赔率与风险核验继续独立。</p></div>
      {stock.catalyst&&<div><h3>快照保存的催化剂</h3><p>{stock.catalyst.date} · {stock.catalyst.title}</p><a href={stock.catalyst.sourceUrl} target="_blank" rel="noreferrer">{stock.catalyst.sourceLabel}<ExternalLink size={14}/></a></div>}
      <div className="ctr-link-actions">{onOpenCalendar&&<button onClick={()=>onOpenCalendar(stock.ticker)}><CalendarDays size={18}/>查看关联日历</button>}{onOpenReview&&<button onClick={()=>onOpenReview(stock.ticker)}><ChartNoAxesCombined size={18}/>进入事件后复盘</button>}</div>
      <p className="ctr-footnote">快照来源与事件日程分别核验，日历星级不改变温度分。</p>
    </aside></div>
    <section className="ctr-section"><div className="ctr-section-heading"><h2>六维研究证据</h2><span>事实、系统分析、代理推断和缺项分别标注</span></div><div className="ctr-dimension-list">{Object.entries(dimensionLabels).map(([key,label])=><ResearchEvidence key={key} label={label} value={stock.analysis[key as keyof typeof dimensionLabels]}/>)}</div></section>
    <details className="ctr-section ctr-formula-disclosure" open={expandedFormula} onToggle={e=>setExpandedFormula(e.currentTarget.open)}><summary>温度分数如何计算 · 原始输入与有效权重</summary><ScoreMethodology stock={stock}/></details>
    {stock.priceLevels&&<details className="ctr-section"><summary>历史结构与相对强弱 · 截至 {stock.priceLevels.asOf}</summary><p>该部分是已保存的历史结构，未重新计算为当前支撑或阻力。</p><dl className="ctr-quote-facts"><div><dt>当时结构</dt><dd>{stock.priceLevels.trend}</dd></div><div><dt>相对强弱</dt><dd>{stock.priceLevels.strength.label}</dd></div><div><dt>有效日线</dt><dd>{stock.priceLevels.historyCount}</dd></div></dl><p>{stock.priceLevels.strength.reason}</p><ul>{stock.priceLevels.notes.map((note,i)=><li key={i}>{note}</li>)}</ul></details>}
    {!!peers.length&&<section className="ctr-section"><div className="ctr-section-heading"><h2>同板块资产</h2><span>{peers.length} 只 · 点击代码继续研究</span></div><div className="ctr-peer-links">{peers.map(p=><button key={p.ticker} onClick={()=>onSelectPeer(p.ticker)}>{p.ticker}<small>{number(p.temperature,1)} · {pct(p.weekReturn)}</small></button>)}</div></section>}
  </div>;
}

const DEFAULT_TEMP_URL = process.env.NEXT_PUBLIC_STATIC_HOST === 'true' ? '/research/temperature-snapshot.json' : '/api/temperature';

export function CloudTemperatureResearch({initialTicker,onSelectTicker,onOpenCalendar,onOpenReview,snapshotUrl=DEFAULT_TEMP_URL}:CloudTemperatureResearchProps) {
  const [snapshot,setSnapshot]=useState<CloudTemperatureSnapshot|null>(cachedSnapshot);
  const [loading,setLoading]=useState(!cachedSnapshot);
  const [syncingLive,setSyncingLive]=useState(false);
  const [error,setError]=useState('');const [reload,setReload]=useState(0);
  const [selected,setSelected]=useState<string|null>(initialTicker?.toUpperCase()||null);
  const [search,setSearch]=useState('');const [sector,setSector]=useState('all');const [stage,setStage]=useState('all');const [risk,setRisk]=useState('all');const [scope,setScope]=useState('all');
  const [changedOnly,setChangedOnly]=useState(false);const [sort,setSort]=useState<TemperatureSort>('change');const [ascending,setAscending]=useState(false);const [sessions,setSessions]=useState<PendulumWindow>(20);
  const [showAllRows,setShowAllRows]=useState(false);
  useEffect(()=>{setSelected(initialTicker?.toUpperCase()||null)},[initialTicker]);
  useEffect(()=>{const abort=new AbortController();setLoading(true);setError('');(async()=>{const targetUrl=snapshotUrl.endsWith('.json')?`${snapshotUrl}?t=${Date.now()}`:snapshotUrl;let response=await fetch(targetUrl,{cache:'no-store',signal:abort.signal});if(!response.ok&&snapshotUrl==='/api/temperature')response=await fetch(`/research/temperature-snapshot.json?t=${Date.now()}`,{cache:'no-store',signal:abort.signal});if(!response.ok)throw Error(`快照读取失败（${response.status}）`);const value:unknown=await response.json();if(!isCloudTemperatureSnapshot(value))throw Error('快照格式无法核验，保留上一次有效数据。');cachedSnapshot=value;setSnapshot(value);})().catch(e=>{if(!abort.signal.aborted)setError(e instanceof Error?e.message:'无法读取线上研究快照')}).finally(()=>{if(!abort.signal.aborted)setLoading(false)});return()=>abort.abort()},[snapshotUrl,reload]);
  const syncLiveRegularSession=async(syncScope:'priority'|'all')=>{if(process.env.NEXT_PUBLIC_STATIC_HOST==='true'){setReload(n=>n+1);return;}setSyncingLive(true);setError('');try{const response=await fetch('/api/temperature/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:syncScope})});const payload:unknown=await response.json();if(!response.ok){const msg=(payload as {error?:string})?.error||`同步失败（${response.status}）`;throw Error(msg);}if(!isCloudTemperatureSnapshot(payload))throw Error('重算结果未通过格式校验，已保留原快照。');cachedSnapshot=payload;setSnapshot(payload);}catch(e){setError(e instanceof Error?e.message:'常规盘行情同步失败');}finally{setSyncingLive(false);}};
  const visible=useMemo(()=>{
    const base=filterTemperatureStocks(snapshot?.stocks??[],{search,sector,stage,risk,scope,changedOnly,sort,ascending});
    if(!search&&sector==='all'&&stage==='all'&&risk==='all'&&scope==='all'&&!changedOnly&&sort==='change'){
      const focusOrder=['ANT','SPCX','TSLA'];
      const focusItems=focusOrder.map(tk=>base.find(s=>s.ticker===tk)).filter((s):s is CloudTemperatureStock=>Boolean(s));
      const rest=base.filter(s=>!focusOrder.includes(s.ticker));
      return [...focusItems,...rest];
    }
    return base;
  },[snapshot,search,sector,stage,risk,scope,changedOnly,sort,ascending]);
  const renderedRows=useMemo(()=>showAllRows||search.trim()?visible:visible.slice(0,60),[visible,showAllRows,search]);
  const sectors=useMemo(()=>[...new Map((snapshot?.stocks??[]).map(s=>[s.sectorId,s.sectorName])).entries()],[snapshot]);
  const select=(ticker:string|null)=>{setSelected(ticker);onSelectTicker?.(ticker??'');window.scrollTo({top:0,behavior:'instant'})};
  const selectedStock=snapshot?.stocks.find(s=>s.ticker===selected);
  const freshness=snapshot?cloudSnapshotFreshness(snapshot):null;
  const setSectorView=(value:string)=>{setSector(value);setSearch('');document.getElementById('ctr-assets')?.scrollIntoView({behavior:'smooth',block:'start'})};
  return <div className="cloud-temperature-research">
    <div className={`ctr-data-status ${freshness?.state==='current'?'current':'historical'}`} role="status"><Database size={18}/><div><strong>{snapshot?`行情截至 ${snapshot.analysisAsOf} · ${freshness?.state==='current'?'完整常规盘':'历史 / 待更新'}`:'正在读取已发布的温度快照'}</strong>{snapshot&&<span>采集 {snapshot.generatedAt.replace('T',' ').slice(0,16)} UTC · {snapshot.stocks.length}/{snapshot.inventoryTotal} 资产 · 本次失败 {snapshot.failures.length} 只</span>}</div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button disabled={loading||syncingLive} onClick={()=>void syncLiveRegularSession('all')}><RefreshCw size={16} className={syncingLive?'ctr-spinning':''}/>{syncingLive?`同步${snapshot?.inventoryTotal??293}项常规盘中…`:'同步最新常规盘温度'}</button><button disabled={loading||syncingLive} onClick={()=>setReload(n=>n+1)}><RefreshCw size={16} className={loading?'ctr-spinning':''}/>{loading?'读取中':'重读快照'}</button></div></div>
    {snapshot&&<p className="ctr-status-explanation">{freshness?.message} 页面读取时间不作为行情更新时间。{snapshot.cloudPublication?.notice}</p>}
    {error&&<p className="ctr-warning" role="alert">{error} {snapshot?'仍展示上一次有效快照。':'请重试读取，暂不计算任何温度。'}</p>}
    {!snapshot&&loading&&<div className="ctr-empty">正在载入真实研究数据与历史序列…</div>}
    {snapshot&&selected&&!selectedStock&&<section className="ctr-section"><h1>{selected} 尚无已发布的温度记录</h1><p>该代码没有对应快照，不以其他公司数据或示例分数补齐。</p><button onClick={()=>select(null)}>返回全部资产</button></section>}
    {snapshot&&selectedStock?<StockDetail key={selectedStock.ticker} stock={selectedStock} snapshot={snapshot} onBack={()=>select(null)} onOpenCalendar={onOpenCalendar} onOpenReview={onOpenReview} onSelectPeer={ticker=>select(ticker)}/>:snapshot&&!selected&&<>
      <header className="ctr-page-heading"><div><h1><Thermometer size={30}/>温度研究</h1><p>从环境、板块进入个股；ANT / SPCX / TSLA 默认置顶展示，温度、研究证据和风险闸门分别阅读。</p></div><span className="ctr-tag">模型 {snapshot.scoringVersion||'版本待核验'}</span></header>
      <section className="ctr-section ctr-environment"><div><div className="ctr-section-heading"><h2>市场环境温度</h2><WindowPicker value={sessions} onChange={setSessions}/></div><div className="ctr-score-summary"><Score value={snapshot.environment.score} large/><div><span className="ctr-tag">{snapshot.environment.stage}</span><p>{snapshot.environment.summary}</p></div></div><div className="ctr-benchmark-line">{snapshot.environment.benchmarks.map(b=><span key={b.ticker}><b>{b.ticker}</b> 五日 {pct(b.weekReturn)} · 二十日 {pct(b.monthReturn)}</span>)}</div></div><TemperatureLine history={validTemperatureHistory(snapshot.environment.history,snapshot.environment.asOf,snapshot.scoringVersion)} asOf={snapshot.environment.asOf} score={snapshot.environment.score} sessions={sessions} notice={snapshot.environment.historyNotice}/></section>
      <section className="ctr-section"><div className="ctr-section-heading"><h2>板块温度与传导</h2><span>点击板块筛选资产 · ETF与参考资产不纳入普通股票广度</span></div><div className="ctr-sector-grid">{snapshot.sectors.map(s=><SectorRow key={s.id} sector={s} snapshot={snapshot} selected={sector===s.id} onSelect={()=>setSectorView(s.id)}/>)}</div></section>
      <section className="ctr-section ctr-assets" id="ctr-assets"><div className="ctr-section-heading"><h2>资产温度雷达 <span>{visible.length} / {snapshot.stocks.length}</span></h2><button className="ctr-text-button" onClick={()=>{setSearch('');setSector('all');setStage('all');setRisk('all');setScope('all');setChangedOnly(false);setShowAllRows(false);}}>重置筛选</button></div>
        <div className="ctr-filters"><label className="ctr-search"><Search size={18}/><input aria-label="搜索温度资产" placeholder="搜索代码、名称、板块 (如 ANT / SPCX / TSLA)" value={search} onChange={e=>setSearch(e.target.value)}/></label><select aria-label="温度板块筛选" value={sector} onChange={e=>setSector(e.target.value)}><option value="all">全部板块</option>{sectors.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select><select aria-label="温度阶段筛选" value={stage} onChange={e=>setStage(e.target.value)}><option value="all">全部阶段</option>{stages.map(s=><option key={s}>{s}</option>)}</select><select aria-label="温度风险筛选" value={risk} onChange={e=>setRisk(e.target.value)}><option value="all">全部风险状态</option><option value="pending">风险待核验</option><option value="red">已核验红色</option><option value="yellow">已核验黄色</option><option value="green">已核验绿色</option></select><select aria-label="温度扫描范围" value={scope} onChange={e=>setScope(e.target.value)}><option value="all">全部资产</option><option value="active">日常扫描</option><option value="manual">仅手动</option><option value="reference">参考资产</option></select><select aria-label="温度排序" value={sort} onChange={e=>setSort(e.target.value as TemperatureSort)}><option value="change">按温度变化</option><option value="temperature">按温度分数</option><option value="week">按五日表现</option><option value="relative">按相对强弱</option><option value="ticker">按代码</option></select><button aria-label={ascending?'切换为降序':'切换为升序'} onClick={()=>setAscending(v=>!v)}><ArrowUpDown size={17}/>{ascending?'升序':'降序'}</button></div>
        <label className="ctr-check"><input type="checkbox" checked={changedOnly} onChange={e=>setChangedOnly(e.target.checked)}/>只看明显变化：温差≥6分、单日涨跌≥3%或红色风险</label>
        <div className="ctr-table-scroll"><table className="ctr-stock-table"><thead><tr><th>资产 / 板块</th><th>温度 / 100</th><th>温差 / 阶段</th><th>五日 / 相对 SPY</th><th>风险闸门</th><th>研究线索</th><th>行情日期</th><th><span className="ctr-sr-only">打开详情</span></th></tr></thead><tbody>{renderedRows.map(s=><tr key={s.ticker}><td><button className="ctr-ticker-button" onClick={()=>select(s.ticker)}><strong>{s.ticker}</strong><span>{s.name}</span></button><small>{s.sectorName}</small></td><td><Score value={s.temperature}/><div className="ctr-score-track"><i style={{width:`${Math.max(0,Math.min(100,s.temperature??0))}%`}}/></div></td><td><Direction stock={s}/><small>{s.stage}</small></td><td><b className={(s.weekReturn??0)>0?'ctr-positive':(s.weekReturn??0)<0?'ctr-negative':''}>{pct(s.weekReturn)}</b><small>相对 {pct(s.relativeWeek)}</small></td><td><Risk stock={s}/></td><td className="ctr-reason">{s.reasons[0]||'研究证据待补充'}<small>{s.analysis.crowding.state} · 量比 {number(s.volumeRatio,2)}</small></td><td>{s.asOf}{snapshot.failures.some(f=>f.ticker===s.ticker)&&<small className="ctr-negative">失败后保留</small>}</td><td><button className="ctr-open-stock" aria-label={`查看 ${s.ticker} 温度详情`} onClick={()=>select(s.ticker)}><ChevronRight size={20}/></button></td></tr>)}</tbody></table>{!visible.length&&<div className="ctr-empty">没有匹配资产；可重置筛选查看全部已发布数据。</div>}</div>
        {visible.length>renderedRows.length&&<div className="ctr-show-more-bar"><button type="button" className="ctr-show-more-btn" onClick={()=>setShowAllRows(true)}>展开全部 {visible.length} 只资产（当前极速展示前 {renderedRows.length} 只 · 搜索框可直接检索全池）</button></div>}
      </section>
      <details className="ctr-section"><summary>数据来源、覆盖与失败记录</summary><p>{snapshot.provider}</p><p>原始采集时间 {snapshot.generatedAt} · 评分版本 {snapshot.scoringVersion||'未知'} · 常规盘策略 {snapshot.policy}</p>{snapshot.cloudPublication&&<p>上云发布 {snapshot.cloudPublication.publishedAt} · 此时间不代表新行情。</p>}<ul>{(snapshot.qualityWarnings??[]).map((s,i)=><li key={i}>{s}</li>)}</ul>{snapshot.failures.length?<ul>{snapshot.failures.map(f=><li key={f.ticker}><strong>{f.ticker}</strong>：{f.reason}</li>)}</ul>:<p>本快照未记录失败资产。</p>}</details>
    </>}
    {snapshot&&<footer className="ctr-footer">数据与评分由原温度系统迁移，研究日期和缺项保留。页面刷新不自动抓取新报价；温度、星级与风险颜色均不生成买卖指令。</footer>}
  </div>;
}
function SectorRow({sector,snapshot,selected,onSelect}:{sector:CloudTemperatureSector;snapshot:CloudTemperatureSnapshot;selected:boolean;onSelect:()=>void}) {
  const history=validTemperatureHistory(sector.history,sector.asOf,snapshot.scoringVersion);
  const described=describePendulum(history?.points??[],5);
  return <button className={`ctr-sector-row ${selected?'selected':''}`} onClick={onSelect}><span><strong>{sector.name}</strong><small>{sector.benchmark} · {sector.asOf}</small></span><Score value={sector.score}/><span><b>{sector.stage}</b><small>{described.delta==null?'历史温差待核验':`五日温差 ${described.delta>0?'+':''}${number(described.delta,1)}`}</small></span><span><b>{pct(sector.weekReturn)}</b><small>相对 SPY {pct(sector.relativeWeek)}</small></span><span><b>上涨 {number(sector.breadth,0)}%</b><small>{sector.memberCount}只普通股票</small></span><ChevronRight size={17}/></button>;
}
export default CloudTemperatureResearch;
