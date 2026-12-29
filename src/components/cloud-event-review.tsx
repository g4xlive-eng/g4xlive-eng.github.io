'use client';
import {useEffect,useMemo,useState} from 'react';
import {ArrowRight,CalendarDays,Database,FileText,RefreshCw,Search,ShieldCheck} from 'lucide-react';
import type {CalendarEvent} from '../types';
import type {ResearchRecord,WorkspaceBackup} from '../lib/storage';
import {getAssetRelation} from '../lib/workbench';
import {buildEventReview,completedReviewDate,type EventReviewNode,type ReviewEvent} from '../research/review/event-review-model';
import {getRegularSessionContext,shiftCalendarDate} from '../research/shared/us-trading-calendar';
import type {ReviewArchiveBundle,ReviewMarketSnapshot} from '../research/shared/review-types';
import {resolveEventUpdate,type EventUpdateInfo,type UpdatableEventLike} from '../lib/event-updates';
import './cloud-event-review.css';
import ImportanceStars from './importance-stars';
import NewCircleBadge from './new-circle-badge';
import {getResearchImportance} from '../lib/importance-level';

export interface CloudEventReviewProps {
 events:CalendarEvent[];records:WorkspaceBackup['records'];symbols:string[];
 updateIndex?:Map<string,EventUpdateInfo>;
 onOpenEvent:(event:CalendarEvent)=>void;
 onRecordChange?:(eventId:string,patch:Partial<ResearchRecord>)=>void;
 snapshot?:ReviewMarketSnapshot|null;
 initialTicker?:string;initialEventId?:string;initialFrom?:string;initialTo?:string;
}
const statusNames={upcoming:'事件尚未发生',cancelled:'日程已取消',hypothesis:'假设复盘','awaiting-data':'等待完整证据',partial:'部分指标可验证',available:'节点证据齐备',unknown:'日期待核验'};
const nodeNames={pending:'等待收盘',missing:'缺少归档',partial:'部分证据',available:'可验证',unsupported:'日期未知',ineligible:'不作事实响应'};
const emptyRecord:ResearchRecord={note:'',checked:[],status:'observing',starred:false};
const validDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(`${value}T12:00:00Z`).toISOString().slice(0,10)===value;
const hasRecord=(record:ResearchRecord|undefined)=>!!record&&(!!record.note||record.starred||!!record.checked.length||record.status!=='observing');
function metric(value:number|null,suffix:string){return value===null?'待验证':`${value>0?'+':''}${value.toFixed(2)}${suffix}`;}
function Evidence({node}:{node:EventReviewNode}){
 return <details className="cer-evidence"><summary>T+{node.horizon} 来源与缺项 <span>{nodeNames[node.status]}</span></summary><div>{node.missing.map(item=><p key={item} className="cer-missing">{item}</p>)}{([['基准',node.baseline],['目标',node.target]] as const).map(([label,item])=><p key={label}><strong>{label}：</strong>{item?`${item.asOf} · ${item.provider} · 生成 ${item.generatedAt} · 评分版本 ${item.scoringVersion}`:'缺少符合要求的归档快照'}</p>)}</div></details>;
}
export default function CloudEventReview({events,records,symbols,updateIndex,onOpenEvent,onRecordChange,snapshot:injectedSnapshot,initialTicker='',initialEventId='',initialFrom='',initialTo=''}:CloudEventReviewProps){
 const [snapshot,setSnapshot]=useState<ReviewMarketSnapshot|null>(injectedSnapshot||null);
 const [bundle,setBundle]=useState<ReviewArchiveBundle|null>(null),[now,setNow]=useState<Date|null>(null);
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[reload,setReload]=useState(0);
 const [ticker,setTicker]=useState(initialTicker.toUpperCase()),[from,setFrom]=useState(validDate(initialFrom)?initialFrom:''),[to,setTo]=useState(validDate(initialTo)?initialTo:'');
 const [eventId,setEventId]=useState(initialEventId),[search,setSearch]=useState(''),[filter,setFilter]=useState('all');
 useEffect(()=>{if(initialTicker)setTicker(initialTicker.toUpperCase());if(initialEventId)setEventId(initialEventId);if(validDate(initialFrom))setFrom(initialFrom);if(validDate(initialTo))setTo(initialTo);},[initialTicker,initialEventId,initialFrom,initialTo]);
 useEffect(()=>{if(injectedSnapshot)setSnapshot(injectedSnapshot);},[injectedSnapshot]);
 useEffect(()=>{
  const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),20000);let active=true;setLoading(true);setNow(new Date());
  const read=async()=>{
   const bust=`?t=${Date.now()}`;
   const response=await fetch(`/research/review-archives.json${bust}`,{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error(`归档读取失败（${response.status}）`);
   const value=await response.json() as ReviewArchiveBundle;if(value.schemaVersion!==1||!Array.isArray(value.archives)||!Array.isArray(value.dates)||value.archives.some(row=>row.archiveVersion!==1||typeof row.scoringVersion!=='string'||!Array.isArray(row.snapshot?.stocks)))throw Error('复盘归档格式无效，已有内容保留');
   if(active)setBundle(value);
   if(!injectedSnapshot){const response=await fetch(`/research/temperature-snapshot.json${bust}`,{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error(`行情快照读取失败（${response.status}）`);const data=await response.json() as ReviewMarketSnapshot;if(!Array.isArray(data.stocks)||typeof data.analysisAsOf!=='string')throw Error('行情快照格式无效');if(active)setSnapshot(data);}
   if(active)setError('');
  };
  read().catch(reason=>{if(active)setError(reason instanceof Error&&reason.name==='AbortError'?'云端证据读取超时，请重试':reason instanceof Error?reason.message:'云端证据暂不可读');}).finally(()=>{clearTimeout(timeout);if(active)setLoading(false);});
  return()=>{active=false;clearTimeout(timeout);controller.abort();};
 },[reload,injectedSnapshot]);
 const assets=useMemo(()=>{const rows=(snapshot?.stocks||[]).filter(stock=>['股票','ETF','指数'].includes(stock.assetType||''));return [...rows].sort((a,b)=>Number(symbols.includes(b.ticker))-Number(symbols.includes(a.ticker))||a.ticker.localeCompare(b.ticker));},[snapshot,symbols]);
 const selectedTicker=assets.some(asset=>asset.ticker===ticker)?ticker:assets.some(asset=>asset.ticker==='SPY')?'SPY':assets[0]?.ticker||'';
 const today=now?getRegularSessionContext(now).dateKey:'';
 const getUpdate=(ev:CalendarEvent)=>today?resolveEventUpdate(ev as UpdatableEventLike,today,updateIndex):null;
 const start=from|| (today?shiftCalendarDate(today,-60):''),end=to||(today?shiftCalendarDate(today,14):'');
 const rangeError=!!start&&!!end&&(!validDate(start)||!validDate(end)||start>end);
 const reviewed=useMemo(()=>{
  if(!now||!start||!end||rangeError||!selectedTicker)return [];
  return events.filter(event=>event.date>=start&&event.date<=end&&getAssetRelation(event,selectedTicker)!=='none'&&(!search||`${event.title} ${event.symbols.join(' ')}`.toLowerCase().includes(search.toLowerCase()))).map(event=>({event,result:buildEventReview(event as ReviewEvent,selectedTicker,bundle?.archives||[],now),updateInfo:today?resolveEventUpdate(event as UpdatableEventLike,today,updateIndex):null})).filter(row=>filter==='all'||filter==='updated'&&Boolean(row.updateInfo)||filter==='record'&&hasRecord(records[row.event.id])||filter==='available'&&['partial','available'].includes(row.result.status)||filter==='missing'&&row.result.status==='awaiting-data').sort((a,b)=>a.event.date.localeCompare(b.event.date)||(a.event.time||'').localeCompare(b.event.time||''));
 },[events,selectedTicker,start,end,rangeError,search,filter,records,bundle,now,today,updateIndex]);
 const recentUpdatedRows=useMemo(()=>reviewed.filter(r=>Boolean(r.updateInfo)).sort((a,b)=>b.event.date.localeCompare(a.event.date)),[reviewed]);
 const selected=reviewed.find(row=>row.event.id===eventId)||reviewed.find(row=>Boolean(row.updateInfo)&&['partial','available'].includes(row.result.status))||reviewed.find(row=>['partial','available'].includes(row.result.status))||reviewed.find(row=>hasRecord(records[row.event.id]))||reviewed.find(row=>row.event.date<=today)||reviewed[0];
 const record=selected?records[selected.event.id]||emptyRecord:emptyRecord;
 const completed=now?completedReviewDate(now):null;
 const savedEvents=useMemo(()=>events.filter(event=>hasRecord(records[event.id])).sort((a,b)=>b.date.localeCompare(a.date)),[events,records]);
 return <section className="cloud-event-review" aria-labelledby="cloud-review-title">
  <header className="cer-page-heading"><div><h1 id="cloud-review-title">观察复盘</h1><p>事前记录、事件日期与事后响应在同一处核对。温度分、事件星级、风险闸门保持独立。</p></div><button className="cer-button" onClick={()=>setReload(value=>value+1)} disabled={loading}><RefreshCw size={18} className={loading?'cer-spin':''}/>{loading?'读取中':'重新读取云端证据'}</button></header>
  <div className="cer-data-status"><Database size={21}/><div><strong>行情截至 {snapshot?.analysisAsOf||'待读取'} · 已完成常规盘 {completed||'待核验'}</strong><p>{bundle?`${bundle.sourceArchiveCount} 份不可变归档 · ${bundle.dates.length} 个行情日期 · 归档覆盖 ${bundle.dates[0]} — ${bundle.dates.at(-1)}`:'正在读取已迁移的历史证据。'}。缺失不填 0，也不以当前报价回填历史。</p>{snapshot?.analysisAsOf&&completed&&snapshot.analysisAsOf<completed&&<p className="cer-missing">当前是历史行情；重新读取证据不会生成新的行情数据。</p>}</div></div>
  {error&&<p className="cer-error" role="alert">{error}。已读取内容保留；可点击重新读取。</p>}
  <div className="cer-controls"><label>观察资产<select aria-label="复盘观察资产" value={selectedTicker} onChange={event=>{setTicker(event.target.value);setEventId('');}}>{!assets.length&&<option value="">等待行情资产目录</option>}{assets.map(asset=><option key={asset.ticker} value={asset.ticker}>{asset.ticker} · {asset.name||asset.ticker}</option>)}</select></label><label>事件起点<input type="date" aria-label="复盘事件起点" min="2025-01-01" max="2030-12-31" value={start} onChange={event=>setFrom(event.target.value)}/></label><label>事件终点<input type="date" aria-label="复盘事件终点" min="2025-01-01" max="2030-12-31" value={end} onChange={event=>setTo(event.target.value)}/></label><label className="cer-search">搜索事件<span><Search size={17}/><input aria-label="搜索复盘事件" value={search} placeholder="事件名称或公司代码" onChange={event=>setSearch(event.target.value)}/></span></label><label>证据筛选<select aria-label="复盘证据筛选" value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">全部已收录事件</option><option value="updated">近期新更条目（新）</option><option value="record">有研究记录</option><option value="available">已有可验证指标</option><option value="missing">缺少完整证据</option></select></label></div>
  <div className="cer-range-actions"><button onClick={()=>{setFrom('');setTo('');setEventId('');}}>最近60天＋未来14天</button><button disabled={!bundle?.dates.length} onClick={()=>{setFrom(bundle!.dates[0]);setTo(bundle!.dates.at(-1)!);setEventId('');setFilter('all');}}>查看归档覆盖区间</button><span>{reviewed.length} 个相关事件（含 {recentUpdatedRows.length} 条新更） · 美东交易日口径</span></div>
  {recentUpdatedRows.length>0&&<div className="cer-updated-strip" aria-label="近期新更事件快捷核对"><span className="cer-updated-strip-label">近期新更事件：</span><div className="cer-updated-strip-list">{recentUpdatedRows.slice(0,8).map(row=><button key={row.event.id} type="button" className={`cer-updated-chip ${selected?.event.id===row.event.id?'is-active':''}`} onClick={()=>setEventId(row.event.id)}><time>{row.event.date.slice(5)}</time><span>{row.event.title}</span><NewCircleBadge info={row.updateInfo} compact/></button>)}</div></div>}
  {rangeError?<p className="cer-empty" role="alert">日期范围无效，请将起点设在终点之前。</p>:loading&&!bundle?<p className="cer-empty">正在读取云端归档；保留原始日期、评分版本与每只资产的证据缺项。</p>:selected?<>
   <label className="cer-event-picker">选择复盘事件<select className={`importance-level importance-${getResearchImportance(selected.event,today||selected.event.date).stars}`} aria-label="选择复盘事件" value={selected.event.id} onChange={event=>setEventId(event.target.value)}>{reviewed.map(row=><option value={row.event.id} key={row.event.id}>{row.event.date} · ★{getResearchImportance(row.event,today||row.event.date).stars} {getResearchImportance(row.event,today||row.event.date).label} · {row.event.title}{row.updateInfo?' (新)':''} · {statusNames[row.result.status]}</option>)}</select></label>
   <header className={`cer-event-heading importance-level importance-${getResearchImportance(selected.event,today||selected.event.date).stars}`}><div><span className={`cer-status ${selected.result.status}`}>{statusNames[selected.result.status]}</span><h2>{selectedTicker} · {selected.event.title}{selected.updateInfo&&<> <NewCircleBadge info={selected.updateInfo} showDetail/></>}</h2><ImportanceStars stars={getResearchImportance(selected.event,today||selected.event.date).stars} compact/><p><CalendarDays size={17}/>{selected.event.date} {selected.event.time?`${selected.event.time} ET`:selected.event.corporate?.session==='after-close'?'盘后 · 分钟待核验':'分钟未提供'} · {getAssetRelation(selected.event,selectedTicker)==='direct'?'代码直接相关':'广泛传导观察'}</p></div><button className="cer-button" onClick={()=>onOpenEvent(selected.event)}>打开事件记录<ArrowRight size={17}/></button></header>
   <p className="cer-method">{selected.result.notice}<br/>基准 {selected.result.baselineDate||'待核验'}：{selected.result.baselineRule}。</p>
   <div className="cer-table-wrap" tabIndex={0} aria-label="T加1、3、5验证指标，可横向滚动"><table><thead><tr><th>验证节点</th><th>目标收盘日</th><th>证据状态</th><th>个股报价变化</th><th>SPY报价变化</th><th>相对SPY</th><th>技术温差</th></tr></thead><tbody>{selected.result.nodes.map(node=><tr key={node.horizon}><th>T+{node.horizon}</th><td>{node.targetDate||'未知'}</td><td><span className={`cer-status ${node.status}`}>{nodeNames[node.status]}</span></td><td>{metric(node.stockReturnPct,'%')}</td><td>{metric(node.benchmarkReturnPct,'%')}</td><td>{metric(node.relativeReturnPp,' 百分点')}</td><td>{metric(node.temperatureDelta,' 分')}</td></tr>)}</tbody></table></div>
   <div className="cer-evidence-list">{selected.result.nodes.map(node=><Evidence key={node.horizon} node={node}/>)}</div>
   <section className="cer-observation"><header><h3><ShieldCheck size={19}/>同一事件的研究记录</h3><button onClick={()=>onOpenEvent(selected.event)}>在日历核对完整清单<ArrowRight size={16}/></button></header><p>{record.starred?'已关注 · ':''}{record.status==='verified'?'证据支持':record.status==='invalidated'?'假设失效':'观察中'} · 已勾选 {record.checked.length} 项</p>{onRecordChange?<><label>我的观察<textarea aria-label="复盘观察笔记" value={record.note} onChange={event=>onRecordChange(selected.event.id,{note:event.target.value})} placeholder="记录事前假设、实际证据、反证与结论变更…"/></label><div className="cer-record-actions">{([{id:'observing',label:'观察中'},{id:'verified',label:'证据支持'},{id:'invalidated',label:'假设失效'}] as const).map(item=><button key={item.id} aria-pressed={record.status===item.id} onClick={()=>onRecordChange(selected.event.id,{status:item.id})}>{item.label}</button>)}</div></>:<blockquote>{record.note||'此事件尚未填写观察笔记。'}</blockquote>}</section>
   <p className="cer-event-source">事件日期来源：{selected.event.source.url?<a href={selected.event.source.url} target="_blank" rel="noreferrer">{selected.event.source.name}</a>:selected.event.source.name} · 核验 {selected.event.source.verifiedAt}</p>
  </>:<p className="cer-empty">当前日期、资产和筛选条件下没有已收录事件。请调整条件，或查看归档覆盖区间。空白不代表没有市场事件。</p>}
  <details className="cer-saved-records"><summary><FileText size={19}/>已保存的观察记录 <span>{savedEvents.length} 条</span></summary>{savedEvents.length?<div>{savedEvents.map(event=><button className={`importance-level importance-${getResearchImportance(event,today||event.date).stars}`} key={event.id} onClick={()=>onOpenEvent(event)}><time>{event.date}</time><strong>{event.title}{getUpdate(event)&&<> <NewCircleBadge info={getUpdate(event)} compact/></>}</strong><span>{records[event.id].note||`清单 ${records[event.id].checked.length} 项`}</span><ArrowRight size={17}/></button>)}</div>:<p>在日历或上方复盘记录中留下观察，便可在这里按同一事件ID继续核对。</p>}</details>
  <details className="cer-boundaries"><summary>复盘口径与数据边界</summary><p>T+1／T+3／T+5 从事件日之后计数，跳过周末与休市；只计算已完成常规盘。官方明确盘后可取事件日收盘为基准，分钟未知且无盘后依据时取前一个完整收盘。</p><p>缺少对应日期的归档、个股日期不符、SPY缺失、盘中快照、未来生成载荷均保留缺项。温差仅比较同一且明确的评分版本；真实不变值可以是0，缺失不能填0。</p><p>报价变化尚未统一核验拆并股、分红与复权口径，不等于总回报。价格变化、温差和相对SPY分别验证，不自动归因为事件，也不生成买卖指令。手动或推断事件保留为假设复盘。</p><p>归档迁移保留全部版本；“重新读取”仅读取站点现有证据。新行情需要由温度研究的数据流程更新并形成新的收盘归档。</p></details>
 </section>;
}
