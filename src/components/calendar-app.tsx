'use client';
import { useEffect, useMemo, useState, useRef } from 'react';
import { Activity, ArrowDownToLine, ArrowRight, Bell, BellRing, Bookmark, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Compass, Database, ExternalLink, FileText, Focus, Layers3, Menu, Newspaper, Plus, Search, Send, Settings2, ShieldCheck, SlidersHorizontal, Star, Thermometer, Trash2, Upload, X } from 'lucide-react';
import { generateCalendar, getEventPhase, getMarketSession, formatEventTime, addTradingDays, inspectEventTime, tradingDayDistance } from '@/lib/calendar';
import type { CalendarEvent } from '@/types';
import { isWorkspaceBackup } from '@/lib/storage';
import { useWorkspaceStore } from '@/lib/workspace-store';
import { StorageTools } from './storage-tools';
import { intersectsEvent, phaseWindows, getAssetRelation, eventsToICS, deriveReminders } from '@/lib/workbench';
import { useOfficialSync, mergeOfficialEvents, sourceCoverageMessage } from '@/lib/official-sync';
import ReminderCenter from './reminder-center';
import MonthCalendar from './month-calendar';
import DisplayControls from './display-controls';
import { eventsOnCalendarDay } from '@/lib/calendar-layout';
import IndexRulesPanel from './index-rules-panel';
import { generateIndexCalendarEvents as generateIndexEvents } from '@/lib/index-events';
import { indexMembershipSessionLabel } from '@/lib/index-membership';
import IndexMembershipEvidence from './index-membership-evidence';
import { generatePeriodicEvents, PERIODIC_GROUPS, PERIODIC_COVERAGE } from '@/lib/periodic-events';
import { generateSeasonalityEvents } from '@/lib/seasonality-events';
import { generateCorporateEvents, isRoutineCorporateActivity, corporateSessionLabel } from '@/lib/corporate-events';
import { CorporateEventEvidence, CorporateStars } from './corporate-event-evidence';
import CorporateMonitorPanel from './corporate-monitor-panel';
import { EventPriority, getEventPriority } from './event-priority';
import { SyncStatus, SyncDetails } from './sync-status';
import CloudTemperatureResearch from './cloud-temperature-research';
import CloudEventReview from './cloud-event-review';
import CloudWorkspaceStatus from './cloud-workspace-status';
import CatalystPanel from './catalyst-panel';
import PreMarketBriefing from './premarket-briefing';
import AlertPushCenter from './alert-push-center';
import FocusSpotlightStrip from './focus-spotlight-strip';
import { SeasonalityPulseBar, SeasonalityAtlasPanel } from './seasonality-pulse-bar';
import NewCircleBadge from './new-circle-badge';
import { countCatalystAlerts, isCatalystAlert, toCatalystCalendarEvent, useCatalystScanner } from '@/lib/catalyst-scanner';
import { buildEventUpdateIndex, resolveEventUpdate, toEasternDateKey, type UpdatableEventLike } from '@/lib/event-updates';
import {getResearchImportance,IMPORTANCE_LEVELS} from '@/lib/importance-level';
import { ClockPanel, ForensicsPanel, SourcesPanel, RiskPanel } from './research-panels';

const cats = { derivatives: {label:'衍生品交割', color:'violet'}, institutional:{label:'机构资金与季节性',color:'green'}, macro:{label:'宏观与财政',color:'blue'}, corporate:{label:'关键公司事件',color:'amber'}, custom:{label:'我的事件',color:'pink'} };
const certs = { official:'官方日程', calculated:'规则推算', inferred:'研究假设', user:'手动录入' };
const phaseLabels = {before:'T−N 提前观察',during:'T₀ 事件执行',after:'T+N 事后验证',inactive:'窗口之外'};
const navItems = [{id:'calendar',name:'周期日历',icon:CalendarDays},{id:'seasonality',name:'季节性与主力图谱',icon:Compass},{id:'briefing',name:'盘前简报',icon:Newspaper},{id:'catalysts',name:'事件预警',icon:BellRing},{id:'companies',name:'重点公司监测',icon:Activity},{id:'temperature',name:'温度研究',icon:Activity},{id:'indices',name:'指数增删与规则',icon:Layers3},{id:'push',name:'外部终端推送（备用）',icon:Send},{id:'clock',name:'盘中时钟',icon:Clock3},{id:'forensics',name:'盘面指纹',icon:Focus},{id:'risk',name:'工具风险',icon:ShieldCheck},{id:'rules',name:'周期规则库',icon:Layers3},{id:'review',name:'观察与复盘',icon:FileText},{id:'reminders',name:'提醒中心',icon:Bell},{id:'sources',name:'数据与来源',icon:Database}];
const navGroups = [{name:'事件日历与情报',ids:['calendar','seasonality','briefing','catalysts','companies','temperature','indices']},{name:'盘中研究',ids:['clock','forensics','risk']},{name:'复盘与管理',ids:['rules','review','reminders','sources','push']}];
// Fiscal-year labels in stable IDs can differ from the event's calendar year.
// Retain the complete sourced company snapshot so old notes remain discoverable.
const corporateEvents = Array.from({length:6},(_,index)=>2025+index).flatMap(generateCorporateEvents);
type RecordData = { note:string; checked:string[]; status:'observing'|'verified'|'invalidated'; starred:boolean };
type StoreData = {version:1;records:Record<string,RecordData>;custom:CalendarEvent[];symbols:string[]};
const initialStore:StoreData = {version:1,records:{},custom:[],symbols:['ANT','SPCX','TSLA','NVDA','SPY','QQQ']};
const emptyRecord:RecordData = {note:'',checked:[],status:'observing',starred:false};
function iso(d:Date) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function parse(s:string) {return new Date(s+'T12:00:00');}
function shift(s:string,n:number) {const d=parse(s);d.setDate(d.getDate()+n);return iso(d);}
function todayET() {return new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function safeEventTime(date:string,time:string|undefined,zone:string){try{return formatEventTime(date,time,zone);}catch{return '时间待修正（夏令时边界）';}}
function displayEventTime(event:CalendarEvent,zone:string){return event.indexChange?indexMembershipSessionLabel(event):event.time?safeEventTime(event.date,event.time,zone):event.corporate?corporateSessionLabel(event):event.ruleId?.startsWith('catalyst-')?'仅确认日期':'全天事件';}
function pretty(s:string) {const d=parse(s); return `${d.getMonth()+1}月${d.getDate()}日`;}
function download(name:string,body:string,type:string) {const url=URL.createObjectURL(new Blob([body],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}

export default function CalendarApp() {
 const [today,setToday]=useState('2026-11-01'); const [date,setDate]=useState('2026-11-01'); const [month,setMonth]=useState('2026-11-01');
 const [nav,setNav]=useState('calendar'); const [view,setView]=useState('month'); const [timezone,setTimezone]=useState('America/New_York');
 const workspace=useWorkspaceStore(initialStore); const {store,setStore,loaded,storageError}=workspace; const sync=useOfficialSync();
 const catalystScan = useCatalystScanner();
 const catalystAlerts = countCatalystAlerts(catalystScan.snapshot.events, today);
 const [importanceFilter,setImportanceFilter]=useState('all');
 const [routeQuery,setRouteQuery]=useState<Record<string,string>>({});
 const navigate=(module:string,query:Record<string,string>={})=>{setNav(module);setRouteQuery(query);setDrawerOpen(false);setMobileMenu(false);const params=new URLSearchParams(query).toString();window.location.hash=module+(params?'?'+params:'');window.scrollTo({top:0});};
 useEffect(()=>{const read=()=>{const [module,params='']=window.location.hash.slice(1).split('?');if(['calendar','seasonality','briefing','catalysts','companies','temperature','review','push'].includes(module)){const query=Object.fromEntries(new URLSearchParams(params));setNav(module);setRouteQuery(query);if(module==='calendar'&&query.event){setSelectedId(query.event);setDrawerOpen(true);if(/^20(?:2[5-9]|30)-\d{2}-\d{2}$/.test(query.date||'')&&Number.isFinite(Date.parse(query.date))){setDate(query.date);setMonth(query.date.slice(0,7)+'-01');}}else setDrawerOpen(false);}};read();window.addEventListener('hashchange',read);return()=>window.removeEventListener('hashchange',read);},[]);
 const [category,setCategory]=useState('all'); const [search,setSearch]=useState(''); const [highOnly,setHighOnly]=useState(false); const [starOnly,setStarOnly]=useState(false); const [updatedOnly,setUpdatedOnly]=useState(false); const [showWindows,setShowWindows]=useState(false);const [showActivities,setShowActivities]=useState(false);const [sort,setSort]=useState('priority');
 const [selectedId,setSelectedId]=useState(''); const [stage,setStage]=useState<'before'|'during'|'after'>('before'); const [modal,setModal]=useState(false);const [editing,setEditing]=useState<CalendarEvent|undefined>(); const [toast,setToast]=useState('');
 const [assetFilter,setAssetFilter]=useState('all');const [unreadReminderCount,setUnreadReminderCount]=useState<number|null>(null);const [rangeAnchor,setRangeAnchor]=useState('2026-11-01');const [horizon,setHorizon]=useState(30);const [exportMode,setExportMode]=useState<'anchors'|'stages'|'all'>('all');const [exportAlarm,setExportAlarm]=useState(false);
 const [drawerOpen,setDrawerOpen]=useState(false);const [mobileMenu,setMobileMenu]=useState(false);const focusReturn=useRef<HTMLElement|null>(null);
 const [compactLayout,setCompactLayout]=useState(true);const [dayAgendaOpen,setDayAgendaOpen]=useState(false);
 useEffect(()=>{const media=window.matchMedia('(max-width:1100px)');const update=()=>setCompactLayout(media.matches);update();media.addEventListener('change',update);return()=>media.removeEventListener('change',update);},[]);
 const [symbolInput,setSymbolInput]=useState(''); const importRef=useRef<HTMLInputElement>(null);
 const year=parse(month).getFullYear();
 useEffect(()=>{const refreshDate=()=>{const t=todayET();setToday(t);};const t=todayET();setToday(t);const linked=new URLSearchParams(window.location.hash.split('?')[1]).get('date');const target=linked&&window.location.hash.startsWith('#calendar?')&&/^20(?:2[5-9]|30)-\d{2}-\d{2}$/.test(linked)&&Number.isFinite(Date.parse(linked))?linked:t;setDate(target);setRangeAnchor(target);setMonth(target.slice(0,7)+'-01');const timer=setInterval(refreshDate,60000);return()=>clearInterval(timer);},[]);
 useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(t);}},[toast]);
 const baselineEvents=useMemo(()=>[...Array.from(new Set([year-1,year,year+1,...Object.keys(store.records).map(id=>Number(id.match(/(?:19|20)\d{2}/)?.[0])).filter(v=>v>=2024&&v<=2100)] )).flatMap(y=>[...generateCalendar(y),...generateIndexEvents(y),...generatePeriodicEvents(y),...generateSeasonalityEvents(y)]),...corporateEvents,...store.custom].filter((e,i,all)=>all.findIndex(x=>x.id===e.id)===i).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||'')),[year,store.custom,store.records]);
 const catalystEvents = useMemo(() => catalystScan.snapshot.events.map(toCatalystCalendarEvent), [catalystScan.snapshot.events]);
 const events=useMemo(()=>[...mergeOfficialEvents(sync.snapshot,baselineEvents), ...catalystEvents], [sync.snapshot,baselineEvents,catalystEvents]);
 const updateIndex=useMemo(()=>buildEventUpdateIndex({officialChanges:sync.snapshot?.changes,catalystChanges:catalystScan.snapshot.changes,today}),[sync.snapshot?.changes,catalystScan.snapshot.changes,today]);
 const getEventUpdate=(e:CalendarEvent)=>resolveEventUpdate(e as UpdatableEventLike,today,updateIndex);
 const latestSyncDateET=toEasternDateKey(catalystScan.snapshot.updatedAt||sync.snapshot?.updatedAt)||today;
 const isSeasonalityEvent=(e:CalendarEvent)=>Boolean(e.ruleId?.startsWith('seasonal-')||e.id.startsWith('seasonal-seven-')||e.id.startsWith('yearend-tax-')||e.id.startsWith('fund-tax-window-')||e.id.startsWith('pension-rebalance-'));
 const filtered=events.filter(e=>(showActivities||!isRoutineCorporateActivity(e))&&(!updatedOnly||Boolean(resolveEventUpdate(e as UpdatableEventLike,today,updateIndex)))&&(category==='all'||(category==='indices'?(e.ruleId?.startsWith('index-')||e.id.startsWith('russell-')||e.ruleId==='periodic-msci-review'):category==='seasonality'?isSeasonalityEvent(e):e.category===category))&&(!highOnly||getResearchImportance(e,today).stars>=4)&&(importanceFilter==='all'||(importanceFilter==='4+'?getResearchImportance(e,today).stars>=4:getResearchImportance(e,today).stars===Number(importanceFilter)))&&(!starOnly||store.records[e.id]?.starred)&&(!search||`${e.title} ${e.description} ${e.symbols.join(' ')}`.toLowerCase().includes(search.toLowerCase()))&&(assetFilter==='all'||(assetFilter==='watch'?store.symbols.some(symbol=>getAssetRelation(e,symbol)!=='none'):getAssetRelation(e,assetFilter)!=='none')));
 const activeWeekStart=shift(date,-parse(date).getDay());
 const rangeStart=view==='upcoming'?rangeAnchor:view==='week'?activeWeekStart:month;
 const rangeEnd=view==='upcoming'?shift(rangeAnchor,horizon-1):view==='week'?shift(activeWeekStart,6):iso(new Date(year,parse(month).getMonth()+1,0));
 const rangeUpdatedEvents=useMemo(()=>events.filter(e=>e.date>=rangeStart&&e.date<=rangeEnd&&e.scheduleStatus!=='cancelled'&&(showActivities||!isRoutineCorporateActivity(e))&&Boolean(resolveEventUpdate(e as UpdatableEventLike,today,updateIndex))),[events,rangeStart,rangeEnd,showActivities,today,updateIndex]);
 const allUpdatedEvents=useMemo(()=>events.filter(e=>e.scheduleStatus!=='cancelled'&&(showActivities||!isRoutineCorporateActivity(e))&&Boolean(resolveEventUpdate(e as UpdatableEventLike,today,updateIndex))).sort((a,b)=>b.date.localeCompare(a.date)),[events,showActivities,today,updateIndex]);
 const monthEvents=filtered.filter(e=>intersectsEvent(e,rangeStart,rangeEnd));
 const agendaUpcoming=useMemo(()=>monthEvents.filter(e=>e.date>=today&&e.scheduleStatus!=='cancelled').sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||'')||getResearchImportance(b,today).stars-getResearchImportance(a,today).stars),[monthEvents,today]);
 const agendaPast=useMemo(()=>monthEvents.filter(e=>e.date<today||e.scheduleStatus==='cancelled').sort((a,b)=>b.date.localeCompare(a.date)||(b.time||'').localeCompare(a.time||'')||getResearchImportance(b,today).stars-getResearchImportance(a,today).stars),[monthEvents,today]);
 const reviewedIds=Object.keys(store.records).filter(id=>store.records[id].status!=='observing');
 const catalystById = useMemo(() => new Map(catalystScan.snapshot.events.map(event => [event.id, event])), [catalystScan.snapshot.events]);
 const reminderEvents=events.filter(e=>{
   if(e.scheduleStatus==='cancelled')return false;
   const catalyst=catalystById.get(e.id);
   if(catalyst)return isCatalystAlert(catalyst,today) || (catalyst.state==='scheduled'&&Boolean(store.records[e.id]?.starred));
   return store.records[e.id]?.starred||store.symbols.some(symbol=>getAssetRelation(e,symbol)!=='none');
 });
 const reminderCount=unreadReminderCount??deriveReminders(reminderEvents,today,{reviewedIds}).length;
 const selected=events.find(e=>e.id===selectedId)||filtered.find(e=>e.date===date&&e.scheduleStatus!=='cancelled')||monthEvents.find(e=>e.date>=date&&e.scheduleStatus!=='cancelled')||monthEvents.find(e=>e.scheduleStatus!=='cancelled');
 useEffect(()=>{if(selected){const p=getEventPhase(selected,date);setStage(p==='inactive'?'before':p);}},[selected?.id,date]);
 const record=selected?(store.records[selected.id]||emptyRecord):emptyRecord;
 const setRecord=(patch:Partial<RecordData>)=>{if(selected)setStore(s=>({...s,records:{...s.records,[selected.id]:{...(s.records[selected.id]||emptyRecord),...patch}}}));};
 const openEvent=(e:CalendarEvent,d?:string)=>{const target=d||e.date;window.history.replaceState(null,'','#calendar?'+new URLSearchParams({event:e.id,date:target}).toString());focusReturn.current=document.activeElement as HTMLElement;setDrawerOpen(true);setMobileMenu(false);if(nav!=='calendar'||target<rangeStart||target>rangeEnd){setRangeAnchor(target);setMonth(target.slice(0,7)+'-01');}if(nav!=='calendar'){setView('month');setSearch('');setCategory('all');setAssetFilter('all');setHighOnly(false);setStarOnly(false);setUpdatedOnly(false);setImportanceFilter('all');}setSelectedId(e.id);setDate(target);const p=getEventPhase(e,target);setStage(p==='inactive'?'before':p);};
 const closeDrawer=()=>{setDrawerOpen(false);requestAnimationFrame(()=>focusReturn.current?.isConnected&&focusReturn.current.focus());};
 useEffect(()=>{if(!drawerOpen||!compactLayout)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'){setDrawerOpen(false);requestAnimationFrame(()=>focusReturn.current?.isConnected&&focusReturn.current.focus());}if(event.key==='Tab'){const items=Array.from(document.querySelectorAll<HTMLElement>('#event-detail button:not([disabled]),#event-detail a[href],#event-detail input:not([disabled]),#event-detail textarea:not([disabled])')).filter(item=>item.getClientRects().length>0);if(!items.length)return;const first=items[0],last=items[items.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}};document.addEventListener('keydown',onKey);document.getElementById('close-event-detail')?.focus();return()=>{document.body.style.overflow=previous;document.removeEventListener('keydown',onKey);};},[drawerOpen,compactLayout]);
 useEffect(()=>{if(nav!=='calendar')setDrawerOpen(false);setMobileMenu(false);},[nav]);
 useEffect(()=>{if(!mobileMenu)return;const previous=document.body.style.overflow;if(compactLayout)document.body.style.overflow='hidden';const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){setMobileMenu(false);document.querySelector<HTMLElement>('.mobile-nav-toggle')?.focus();}};document.addEventListener('keydown',close);return()=>{document.body.style.overflow=previous;document.removeEventListener('keydown',close);};},[mobileMenu,compactLayout]);
 const dayEvents=(d:string)=>eventsOnCalendarDay(filtered,d,showWindows).sort((a,b)=>Number(b.date===d)-Number(a.date===d)||Number(Boolean(getEventUpdate(b)))-Number(Boolean(getEventUpdate(a)))||getResearchImportance(b,today).stars-getResearchImportance(a,today).stars||(a.time||'').localeCompare(b.time||''));
 const selectedDayEvents=dayEvents(date).sort((a,b)=>Number(b.date===date)-Number(a.date===date)||(a.time||'00:00').localeCompare(b.time||'00:00'));
 const selectCalendarDate=(d:string)=>{setDate(d);setSelectedId('');if(d.slice(0,7)!==month.slice(0,7))setMonth(d.slice(0,7)+'-01');};
 const showDay=(d:string)=>{selectCalendarDate(d);setDayAgendaOpen(true);if(compactLayout)setDrawerOpen(true);requestAnimationFrame(()=>document.getElementById('selected-day-agenda')?.scrollIntoView({behavior:'smooth',block:'nearest'}));};
 const move=(n:number)=>{if(view==='upcoming'){const d=shift(rangeAnchor,n*horizon);setRangeAnchor(d);setDate(d);setMonth(d.slice(0,7)+'-01');}else if(view==='week'){const d=shift(date,n*7);setDate(d);setMonth(d.slice(0,7)+'-01');}else{const d=parse(month);d.setMonth(d.getMonth()+n);setMonth(iso(d));setDate(iso(d));setSelectedId('');}};
 const jumpToday=()=>{setDate(today);setRangeAnchor(today);setMonth(today.slice(0,7)+'-01');setSelectedId('');};
 const exportICS=()=>{try{const body=eventsToICS(filtered.filter(e=>e.scheduleStatus!=='cancelled'),{start:rangeStart,end:rangeEnd,mode:exportMode,alarmMinutes:exportAlarm?15:undefined});download(`ICMF-${rangeStart}-${rangeEnd}.ics`,body,'text/calendar;charset=utf-8');setToast('已导出所选范围的事件与阶段，跨月窗口已包含');}catch(error){setToast(error instanceof Error?error.message:'导出失败，请检查事件时间');}};
 useEffect(()=>{if(assetFilter!=='all'&&assetFilter!=='watch'&&!store.symbols.includes(assetFilter))setAssetFilter('all');},[assetFilter,store.symbols]);
 return <div className={`app-shell b-research-shell ${nav==='calendar'?'calendar-first':nav==='companies'?'corporate-first':''}`}>
  <button className={`mobile-nav-backdrop ${mobileMenu?'is-open':''}`} aria-label="关闭导航菜单" onClick={()=>setMobileMenu(false)}/><aside className={`sidebar ${mobileMenu?'mobile-open':''}`}>
   <button className="b-close-tools" aria-label="关闭研究工具" onClick={()=>setMobileMenu(false)}><X size={20}/></button><a className="brand" href="#" onClick={e=>{e.preventDefault();setNav('calendar');}}><div className="brand-symbol"><Activity size={22}/></div><div><strong>ICMF<span>®</span></strong><small>INSTITUTIONAL INTELLIGENCE</small></div></a>
   <nav aria-label="研究工作台">{navGroups.map(group=><section className="sidebar-nav-group" key={group.name}><h2>{group.name}</h2>{navItems.filter(item=>group.ids.includes(item.id)).map(item=><button key={item.id} className={`nav-item ${nav===item.id?'active':''}`} aria-current={nav===item.id?'page':undefined} onClick={()=>{setNav(item.id);setMobileMenu(false);setDrawerOpen(false);window.scrollTo({top:0});}}><item.icon size={18}/>{item.name}{item.id==='reminders'&&reminderCount>0&&<span className="nav-count">{reminderCount}</span>}{item.id==='review'&&Object.values(store.records).filter(r=>r.starred).length>0&&<span className="nav-count">{Object.values(store.records).filter(r=>r.starred).length}</span>}</button>)}</section>)}</nav>
   <button className="local-workbench-link" onClick={()=>navigate('temperature')}><Activity size={18}/><span>云端温度研究<small>同一站点 · 查看数据截至日</small></span><ArrowRight size={16}/></button>
   <div className="watch-area"><div className="side-caption">观察资产 <button aria-label="添加观察资产" onClick={()=>document.getElementById('symbol-input')?.focus()}><Plus size={14}/></button></div><div className="symbol-list">{store.symbols.map(s=><span key={s}><button className={assetFilter===s?'asset-selected':''} aria-label={`筛选资产${s}`} onClick={()=>{setAssetFilter(s);setNav('calendar');}}>{s}</button><button aria-label={`移除${s}`} onClick={()=>setStore(x=>({...x,symbols:x.symbols.filter(v=>v!==s)}))}><X size={11}/></button></span>)}</div><form onSubmit={e=>{e.preventDefault();const symbol=symbolInput.trim().toUpperCase();if(/^[A-Z0-9.^=-]{1,12}$/.test(symbol)&&!store.symbols.includes(symbol)){setStore(s=>({...s,symbols:[...s.symbols,symbol]}));setSymbolInput('');}else setToast('请输入未添加的有效资产代码');}}><input id="symbol-input" aria-label="观察资产代码" placeholder="添加代码，回车确认" value={symbolInput} onChange={e=>setSymbolInput(e.target.value)}/></form><small>用于研究记录，不代表持仓</small></div>
   <div className="sidebar-bottom"><div className="connection"><span/>日程持续核验 <em>4.2</em></div><button onClick={()=>setNav('sources')}><CircleHelp size={16}/> 数据说明与使用边界 <ArrowRight size={14}/></button><div className="user-chip"><div>研</div><span>个人研究空间<small>私有云端与浏览器副本</small></span><ShieldCheck size={16}/></div></div>
  </aside>
  <div className="main-shell">
   <header className="topbar b-masthead"><button className="mobile-nav-toggle" aria-label="打开导航菜单" aria-expanded={mobileMenu} onClick={()=>setMobileMenu(true)}><Menu size={20}/></button><a className="b-header-brand" href="#" onClick={e=>{e.preventDefault();navigate('calendar');}}><Activity size={24}/><strong>ICMF</strong><span>美股事件投研台</span></a><nav className="b-primary-nav" aria-label="主要功能"><button className={!['seasonality','review','catalysts','companies','temperature','briefing','push'].includes(nav)?'selected':''} onClick={()=>navigate('calendar')}><CalendarDays size={18}/>事件日历</button><button className={nav==='seasonality'?'selected':''} aria-current={nav==='seasonality'?'page':undefined} onClick={()=>navigate('seasonality')}><Compass size={18}/>季节主力</button><button className={nav==='briefing'?'selected':''} aria-current={nav==='briefing'?'page':undefined} onClick={()=>navigate('briefing')}><Newspaper size={18}/>盘前简报</button><button className={nav==='catalysts'?'selected':''} aria-current={nav==='catalysts'?'page':undefined} onClick={()=>navigate('catalysts')}><BellRing size={18}/>事件预警{catalystAlerts>0&&<span className="b-catalyst-count" aria-label={`${catalystAlerts} 条重点预警`}>{catalystAlerts}</span>}</button><button className={nav==='companies'?'selected':''} aria-current={nav==='companies'?'page':undefined} onClick={()=>navigate('companies')}><Focus size={18}/>重点公司</button><button className={nav==='temperature'?'selected':''} onClick={()=>navigate('temperature')}><Thermometer size={18}/>温度研究</button><button className={nav==='review'?'selected':''} onClick={()=>navigate('review')}><FileText size={18}/>观察复盘</button></nav><div className="topbar-right"><DisplayControls/><span className="data-mode">实时核验 · 仅高管增持</span><button className="timezone" onClick={()=>setTimezone(t=>t==='America/New_York'?'Asia/Shanghai':'America/New_York')}><Clock3 size={15}/>{timezone==='America/New_York'?'美东 ET':'北京 CST'}<ChevronDown size={13}/></button><button className="b-tools-toggle" aria-expanded={mobileMenu} onClick={()=>setMobileMenu(!mobileMenu)}><Menu size={16}/>工具{reminderCount>0&&<span>{reminderCount}</span>}</button></div></header>
   <main>
    {(workspace.cloud.status==='conflict'||workspace.conflicts.length>0)&&<CloudWorkspaceStatus workspace={workspace}/>}
    {!['calendar','seasonality','briefing','catalysts','companies','temperature','review','push'].includes(nav)&&(<div className="page-heading"><div><h1>{navItems.find(x=>x.id===nav)?.name}</h1><p>{nav==='calendar'?'先看关键事件，再看时间紧迫度，最后核对观察证据。':'把观察留在证据上，把判断放回时间中。'}</p></div><div className="heading-actions"><button className="button secondary" onClick={exportICS}><ArrowDownToLine size={15}/>导出日历</button><button className="button primary" onClick={()=>{setEditing(undefined);setModal(true);}}><Plus size={16}/>新建事件</button></div></div>)}
    {workspace.writeBlocked&&<div className="notice danger">记录保护已启用，自动写入已暂停。<button className="text-button" onClick={()=>setNav('review')}>打开备份与恢复</button></div>}{workspace.conflicts.length>0&&<div className="notice">检测到多标签记录冲突，双方版本已保留。<button className="text-button" onClick={()=>setNav('review')}>处理冲突</button></div>}
    {nav==='calendar'&&<>
    <FocusSpotlightStrip catalystEvents={catalystScan.snapshot.events} activeSearch={search} today={today} updateIndex={updateIndex} onFilterCalendarTicker={ticker=>{setCategory('all');setImportanceFilter('all');setHighOnly(false);setStarOnly(false);setUpdatedOnly(false);setAssetFilter('all');setSearch(ticker);}} onOpenTemperature={ticker=>navigate('temperature',{ticker})} onOpenCatalystFilter={({kind,keyword})=>navigate('catalysts',{...(kind&&kind!=='all'?{kind}:{}),...(keyword?{q:keyword}:{})})} onOpenEvent={ev=>openEvent(toCatalystCalendarEvent(ev),ev.date)}/>
    <SeasonalityPulseBar today={today} viewedMonth={month} isSeasonalityFilterActive={category==='seasonality'} updateIndex={updateIndex} onOpenEvent={(ev,d)=>openEvent(ev,d||ev.date)} onToggleSeasonalityFilter={()=>setCategory(c=>c==='seasonality'?'all':'seasonality')} onOpenAtlas={()=>navigate('seasonality')}/>
    <section className="ft-command-bar" aria-label="事件日历主控栏">
      <div className="ft-cmd-period">
        <h2>{year}<span>年</span>{parse(month).getMonth()+1}<span>月</span></h2>
        <div className="ft-cmd-nav">
          <button type="button" className="ft-icon-btn" aria-label="上一周期" onClick={()=>move(-1)}><ChevronLeft size={18}/></button>
          <button type="button" className="ft-today-btn" onClick={jumpToday}>今天</button>
          <button type="button" className="ft-icon-btn" aria-label="下一周期" onClick={()=>move(1)}><ChevronRight size={18}/></button>
        </div>
        <span className="ft-cmd-count">{monthEvents.filter(e=>e.date>=rangeStart&&e.date<=rangeEnd&&e.scheduleStatus!=='cancelled').length} 项事件</span>
        <button type="button" className="ft-source-pill" onClick={()=>setNav('sources')} title={sourceCoverageMessage(sync.snapshot,rangeStart,rangeEnd)}>
          <i className="ft-live-dot"/>
          <span>{sync.loading?'同步中':`${(sync.snapshot?.sources.filter(s=>s.status==='ok').length||3) + catalystScan.snapshot.sources.filter(s=>s.status==='ok').length} 官方源在线`}</span>
        </button>
        <button
          type="button"
          className={`ft-update-pill ${updatedOnly?'is-active':''} ${allUpdatedEvents.length>0?'has-updates':''}`}
          aria-pressed={updatedOnly}
          title={`最近云端巡检同步：美东 ${latestSyncDateET} · 点击${updatedOnly?'恢复显示全部日程':'仅看带「新」标的近期新更事件'}`}
          onClick={()=>{
            const next=!updatedOnly;
            setUpdatedOnly(next);
            if(next&&rangeUpdatedEvents.length===0&&allUpdatedEvents.length>0){
              const target=allUpdatedEvents[0].date;
              setDate(target);setRangeAnchor(target);setMonth(target.slice(0,7)+'-01');
            }
          }}
        >
          <span className="ft-new-circle is-compact" aria-hidden="true">新</span>
          <span>{rangeUpdatedEvents.length>0?`新更 ${rangeUpdatedEvents.length} 项`:allUpdatedEvents.length>0?`全库新更 ${allUpdatedEvents.length} 项`:'已同步最新'}</span>
          <small>{latestSyncDateET.slice(5)} 同步</small>
        </button>
      </div>

      <div className="ft-cmd-categories" role="tablist" aria-label="事件分类">
        {[{id:'all',label:'全部'},{id:'corporate',label:'公司与增持'},{id:'macro',label:'宏观监管'},{id:'seasonality',label:'季节主力'},{id:'institutional',label:'机构调仓'},{id:'derivatives',label:'交割'}].map(c=>(
          <button key={c.id} type="button" className={category===c.id?'is-active':''} aria-pressed={category===c.id} onClick={()=>setCategory(c.id)}>
            {c.id!=='all'&&<i className={`ft-cat-dot ${c.id}`}/>}{c.label}
          </button>
        ))}
        <button type="button" className={`ft-star-toggle ${highOnly||importanceFilter==='4+'?'is-active':''}`} aria-pressed={highOnly||importanceFilter==='4+'} onClick={()=>{const next=!(highOnly||importanceFilter==='4+');setHighOnly(next);setImportanceFilter('all');}} title="只看 4 星与 5 星重磅催化">
          <Star size={13}/>4★+ 重点
        </button>
      </div>

      <div className="ft-cmd-tools">
        <label className="ft-search-box">
          <Search size={15}/>
          <input aria-label="快捷搜索事件" placeholder="搜索代码或事件 (ANT · SPCX · TSLA)" value={search} onChange={e=>setSearch(e.target.value)}/>
          {search&&<button type="button" className="ft-search-clear" aria-label="清除搜索" onClick={()=>setSearch('')}><X size={13}/></button>}
        </label>

        <div className="ft-view-tabs" role="group" aria-label="日历视图">
          {[{id:'month',label:'月历'},{id:'week',label:'周历'},{id:'agenda',label:'时间轴'},{id:'upcoming',label:'观察窗'}].map(v=>(
            <button key={v.id} type="button" className={view===v.id?'is-active':''} aria-pressed={view===v.id} onClick={()=>setView(v.id)}>{v.label}</button>
          ))}
        </div>

        <details className="calendar-filters ft-filter-popover">
          <summary><SlidersHorizontal size={15}/><span>筛选</span>{(category!=='all'||search||highOnly||starOnly||updatedOnly||assetFilter!=='all'||importanceFilter!=='all'||showWindows||showActivities)&&<b className="filter-active-dot"/>}</summary>
          <div className="calendar-filter-content">
            <div className="filterbar">
              <label className="calendar-month-jump"><span>跳转月份</span><input type="month" aria-label="跳转月份" min="2025-01" max="2030-12" value={month.slice(0,7)} onChange={e=>{if(e.target.value){setMonth(e.target.value+'-01');setDate(e.target.value+'-01');setRangeAnchor(e.target.value+'-01');setSelectedId('');}}}/></label>
              <select aria-label="按星级筛选" value={importanceFilter} onChange={e=>setImportanceFilter(e.target.value)}><option value="all">全部星级</option><option value="4+">4星以上 · 重点与核心</option>{IMPORTANCE_LEVELS.map(level=><option key={level.stars} value={level.stars}>{level.stars}星 · {level.label}</option>)}</select>
              <select aria-label="事件分类" value={category} onChange={e=>setCategory(e.target.value)}><option value="all">全部周期</option><option value="seasonality">季节性与主力资金</option><option value="indices">指数增删与调权</option>{Object.entries(cats).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select>
              <button type="button" className={`filter-button ${starOnly?'on':''}`} onClick={()=>setStarOnly(!starOnly)}><Bookmark size={14}/>已收藏</button>
              <button type="button" className={`filter-button ${updatedOnly?'on':''}`} onClick={()=>setUpdatedOnly(!updatedOnly)}><span className="ft-new-circle is-compact" aria-hidden="true">新</span>只看新更</button>
              <select aria-label="资产关联筛选" value={assetFilter} onChange={e=>setAssetFilter(e.target.value)}><option value="all">全部资产</option><option value="watch">我的观察资产</option>{store.symbols.map(symbol=><option key={symbol} value={symbol}>{symbol} 关联事件</option>)}</select>
              <label className="window-switch"><input type="checkbox" checked={showWindows} onChange={e=>setShowWindows(e.target.checked)}/>显示前后观察窗口</label>
              <label className="window-switch"><input type="checkbox" checked={showActivities} onChange={e=>setShowActivities(e.target.checked)}/>显示一般公司活动</label>
              <button type="button" className="text-button" onClick={()=>{setCategory('all');setSearch('');setHighOnly(false);setStarOnly(false);setUpdatedOnly(false);setAssetFilter('all');setShowActivities(false);setShowWindows(false);setImportanceFilter('all');}}>重置全部筛选</button>
            </div>
            <div className="range-controls">
              <div><small>当前区间：{rangeStart} — {rangeEnd}</small>{view==='upcoming'&&<><select aria-label="未来窗口天数" value={horizon} onChange={e=>setHorizon(Number(e.target.value))}><option value={14}>未来14天</option><option value={30}>未来30天</option></select><input type="date" aria-label="未来窗口起点" value={rangeAnchor} onChange={e=>{if(e.target.value){setRangeAnchor(e.target.value);setMonth(e.target.value.slice(0,7)+'-01');setDate(e.target.value);}}}/></>}{(view==='agenda'||view==='upcoming')&&<select aria-label="事件排序" value={sort} onChange={e=>setSort(e.target.value)}><option value="priority">按待发生正序 / 已发生倒序</option><option value="date">纯日期顺序</option></select>}</div>
              <div className="export-options"><select aria-label="导出节点范围" value={exportMode} onChange={e=>setExportMode(e.target.value as typeof exportMode)}><option value="all">事件＋阶段节点</option><option value="anchors">仅事件日</option><option value="stages">仅三阶段窗口</option></select><label><input type="checkbox" checked={exportAlarm} onChange={e=>setExportAlarm(e.target.checked)}/>导出提醒</label><button type="button" className="button secondary" onClick={exportICS}><ArrowDownToLine size={14}/>导出 ICS</button></div>
            </div>
          </div>
        </details>

        <button type="button" className="ft-btn-ghost" onClick={exportICS} title="导出当前区间 ICS 日历"><ArrowDownToLine size={15}/><span>导出</span></button>
        <button type="button" className="ft-btn-primary" aria-label="新建事件" onClick={()=>{setEditing(undefined);setModal(true);}}><Plus size={16}/><span>新建</span></button>
      </div>
    </section>

    <div className="b-workspace-columns"><div className="b-calendar-column">
    {(view==='month'||view==='week')?<>
      <MonthCalendar month={month} selectedDate={date} today={today} week={view==='week'} timezone={timezone} selectedEventId={selected?.id} getDayEvents={dayEvents} getEventUpdate={getEventUpdate} onSelectDate={selectCalendarDate} onOpenEvent={openEvent} onMore={showDay}/>
      <div className="ft-calendar-legend">
        <span className="ft-legend-item"><span className="ft-new-circle is-compact" aria-hidden="true">新</span>近期新收录 / 新进展</span>
        <span className="ft-legend-item"><i className="ft-legend-bar insider"/>高管增持 (Code P)</span>
        <span className="ft-legend-item"><i className="ft-legend-bar seasonal"/>季节与主力资金</span>
        <span className="ft-legend-item"><i className="ft-legend-bar s5"/>5★ 核心窗口</span>
        <span className="ft-legend-item"><i className="ft-legend-bar s4"/>4★ 重点催化</span>
        <span className="ft-legend-item"><i className="ft-legend-bar s3"/>常规日程</span>
        <span className="ft-legend-hint">柔和沉底格为已发生日期 · 顶标高亮为美东今日 ({today}) · 主面板格为未来待发生排期（右上角可随时切换深炭 / 暖纸 / 雾灰护眼色）</span>
      </div>
    </>:
    <section className="calendar-alternate-view panel">
      <div className="agenda">
        {agendaUpcoming.length===0&&agendaPast.length===0?<Empty text="所选范围没有符合筛选的已收录事件，请检查数据覆盖"/>:<>
          {agendaUpcoming.length>0&&(
            <div className="catalyst-zone upcoming-zone">
              <div className="catalyst-zone-header">
                <span className="catalyst-zone-dot upcoming"/>
                <strong>待发生排期（{agendaUpcoming.length} 项）</strong>
                <small>按距离美东今日 {today} 由近及远正序排列</small>
              </div>
              {agendaUpcoming.map(e=><button key={e.id} className={`agenda-row is-upcoming importance-level importance-${getResearchImportance(e,today).stars}`} onClick={()=>openEvent(e,e.date)}><div className="agenda-date"><b>{Number(e.date.slice(-2))}</b><small>{Number(e.date.slice(5,7))}月</small></div><div className={`event-line ${cats[e.category].color}`}><span className="event-dot"/><div><strong>{e.title}{getEventUpdate(e)&&<> <NewCircleBadge info={getEventUpdate(e)}/></>}</strong><small><b className="catalyst-phase-pill upcoming">待发生</b> {e.date} · {certs[e.certainty]} · {displayEventTime(e,timezone)}</small>{view==='upcoming'&&<small>{phaseWindows(e,rangeStart,rangeEnd).map(w=>`${phaseLabels[w.phase]} ${w.start}—${w.end}`).join(' · ')}</small>}</div></div>{e.corporate?<div className="company-list-priority"><CorporateStars event={e}/><small>{getEventPriority(e,today).label}</small></div>:<EventPriority event={e} referenceDate={today} compact/>}<ChevronRight size={16}/></button>)}
            </div>
          )}
          {agendaUpcoming.length>0&&agendaPast.length>0&&(
            <div className="catalyst-timeline-divider" role="separator" aria-label="待发生日程与已发生日程分界线">
              <span className="divider-line"/>
              <span className="divider-badge">美东今日基准线 {today} · 上方为待发生排期（正序） ／ 下方为已发生事件（倒序）</span>
              <span className="divider-line"/>
            </div>
          )}
          {agendaPast.length>0&&(
            <div className="catalyst-zone occurred-zone">
              <div className="catalyst-zone-header">
                <span className="catalyst-zone-dot occurred"/>
                <strong>已发生事件（{agendaPast.length} 项）</strong>
                <small>按发生日期由新到旧倒序排列</small>
              </div>
              {agendaPast.map(e=><button key={e.id} className={`agenda-row is-occurred importance-level importance-${getResearchImportance(e,today).stars}`} onClick={()=>openEvent(e,e.date)}><div className="agenda-date"><b>{Number(e.date.slice(-2))}</b><small>{Number(e.date.slice(5,7))}月</small></div><div className={`event-line ${cats[e.category].color}`}><span className="event-dot"/><div><strong>{e.title}{getEventUpdate(e)&&<> <NewCircleBadge info={getEventUpdate(e)}/></>}</strong><small><b className="catalyst-phase-pill occurred">已发生</b> {e.date} · {certs[e.certainty]} · {displayEventTime(e,timezone)}</small>{view==='upcoming'&&<small>{phaseWindows(e,rangeStart,rangeEnd).map(w=>`${phaseLabels[w.phase]} ${w.start}—${w.end}`).join(' · ')}</small>}</div></div>{e.corporate?<div className="company-list-priority"><CorporateStars event={e}/><small>{getEventPriority(e,today).label}</small></div>:<EventPriority event={e} referenceDate={today} compact/>}<ChevronRight size={16}/></button>)}
            </div>
          )}
        </>}
      </div>
    </section>}
    <details className="calendar-data-status"><summary><Database size={14}/>{sync.loading?'正在读取官方日程状态':`官方日程 ${sync.snapshot?.sources.filter(s=>s.status==='ok').length||0}/${sync.snapshot?.sources.length||3} 源可用`}<span>来源与覆盖范围</span></summary><SyncStatus sync={sync} onDetails={()=>setNav('sources')}/><p className="coverage-note">{sourceCoverageMessage(sync.snapshot,rangeStart,rangeEnd)}</p><p>空白日期只表示没有已收录事件；具体增删名单与未覆盖日期需核对官方来源。重要性为研究分档，紧迫度以美东今天 {today} 的交易日距离计算。</p></details>
    </div>{(!compactLayout||drawerOpen)&&<>{compactLayout&&<button className="event-detail-backdrop" aria-label="关闭事件详情遮罩" onClick={closeDrawer}/>}
    <aside className={`event-detail panel ${compactLayout?'detail-drawer':'b-event-reader'}`} id="event-detail" role={compactLayout?'dialog':'region'} aria-modal={compactLayout?true:undefined} aria-labelledby="drawer-event-title"><div className="detail-heading"><span><Focus size={18}/>事件研读</span><span className="badge">{pretty(date)}</span><button id="close-event-detail" aria-label="关闭事件详情" className={compactLayout?'':'b-reader-close'} onClick={closeDrawer}><X size={21}/></button></div><details className="b-day-disclosure" open={dayAgendaOpen} onToggle={e=>setDayAgendaOpen(e.currentTarget.open)}><summary>当天全部日程 <span>{selectedDayEvents.length} 个节点</span><ChevronDown size={16}/></summary><section className="selected-day-agenda" id="selected-day-agenda"><header><div><small>{new Intl.DateTimeFormat('zh-CN',{weekday:'long'}).format(parse(date))}</small><h3>{pretty(date)}<span>{selectedDayEvents.length} 个事件</span></h3></div><button className="text-button" onClick={()=>{setEditing(undefined);setModal(true);}}><Plus size={16}/>添加事件</button></header>{selectedDayEvents.length?selectedDayEvents.map(e=><button className={`selected-day-event importance-level importance-${getResearchImportance(e,today).stars}`} key={e.id} onClick={()=>openEvent(e,date)}><time>{e.date===date?displayEventTime(e,timezone):'观察窗口'}</time><i className={`agenda-category-dot ${e.category}`}/><span><strong>{e.title}{getEventUpdate(e)&&<> <NewCircleBadge info={getEventUpdate(e)} compact/></>}</strong><small>{e.date===date?certs[e.certainty]:phaseLabels[getEventPhase(e,date)]} · {e.symbols.slice(0,3).join(' / ')}</small></span><b>{e.corporate?<CorporateStars event={e}/>:<>★ {getEventPriority(e,today).stars}</>}</b><ChevronRight size={17}/></button>):<p className="selected-day-empty">当天没有符合筛选的已收录事件。{getMarketSession(date).holiday||'可添加自己的研究日程。'}</p>}</section></details>{selected?<>
      <div className={`detail-body importance-level importance-${getResearchImportance(selected,today).stars}`}><div className="detail-meta"><span className={`badge ${cats[selected.category].color}`}>{cats[selected.category].label}</span><button aria-label="关注事件" className={`star-button ${record.starred?'starred':''}`} onClick={()=>setRecord({starred:!record.starred})}><Bookmark size={20} fill={record.starred?'currentColor':'none'}/></button></div><h2 id="drawer-event-title">{selected.title}{getEventUpdate(selected)&&<> <NewCircleBadge info={getEventUpdate(selected)} showDetail/></>}</h2>{selected.scheduleStatus==='cancelled'&&<p className="notice danger">官方日程已取消，已停止阶段提醒与导出。</p>}{selected.previousDate&&<p className="notice">日程已改期：{selected.previousDate} → {selected.date}，观察记录已保留。</p>}<div className="event-time"><CalendarDays size={14}/>{selected.date}<span>{displayEventTime(selected,timezone)}</span></div><div className="certainty"><ShieldCheck size={13}/>{certs[selected.certainty]}<span>·</span>{phaseLabels[getEventPhase(selected,date)]}</div>{selected.corporate?<CorporateEventEvidence event={selected} referenceDate={today}/>:<EventPriority event={selected} referenceDate={today}/>}<IndexMembershipEvidence event={selected}/>{catalystById.has(selected.id)&&<button className="text-button" onClick={()=>navigate('catalysts')}><BellRing size={15}/>查看原始证据与跟踪状态</button>}<p className="event-description">{selected.description}</p>
       <div className="stage-tabs">{(['before','during','after'] as const).map((s,i)=><button key={s} className={s===stage?'selected':''} onClick={()=>setStage(s)}><small>{['T−N','T₀','T+N'][i]}</small>{['提前观察','事件执行','事后验证'][i]}</button>)}</div>
       <div className="stage-content"><div className="stage-range"><span/> {pretty(selected.stages[stage].start)} — {pretty(selected.stages[stage].end)}</div><h3>{selected.stages[stage].title}</h3><p>{selected.stages[stage].description}</p><div className="check-label">观察与验证清单</div>{selected.stages[stage].checks.map((c,i)=>{const key=stage+'-'+i;return <label className="check-item" key={key}><input type="checkbox" checked={record.checked.includes(key)} onChange={()=>setRecord({checked:record.checked.includes(key)?record.checked.filter(x=>x!==key):[...record.checked,key]})}/><span>{c}</span></label>;})}</div>
       <div className="invalidation"><ShieldCheck size={14}/><p>失效条件：实际日程变更、指标缺失或证据与假设相反时，停止沿用窗口解释并重新核验。</p></div>
       <div className="cloud-related-actions">{selected.symbols[0]&&<button className="button secondary" onClick={()=>navigate('temperature',{ticker:selected.symbols[0]})}>查看关联资产温度</button>}<button className="button secondary" onClick={()=>navigate('review',{event:selected.id,ticker:selected.symbols[0]||'SPY',from:selected.date,to:selected.date})}>查看 T+1 / T+3 / T+5 复盘</button></div><div className="note-heading"><span>我的观察</span><small>{storageError?'存储异常，请导出备份':loaded?(workspace.cloud.status==='saved'?'已保存云端':'浏览器暂存 · 等待云端同步'):'加载中'}</small></div><textarea aria-label="事件观察笔记" placeholder="记录证据、待验证条件与复盘结论…" value={record.note} onChange={e=>setRecord({note:e.target.value})}/><div className="review-status">{([{id:'observing',label:'观察中'},{id:'verified',label:'证据支持'},{id:'invalidated',label:'假设失效'}] as const).map(s=><button key={s.id} className={record.status===s.id?'selected':''} onClick={()=>setRecord({status:s.id})}>{record.status===s.id&&<Check size={11}/>} {s.label}</button>)}</div>
       <div className="source-foot">{selected.source.url?<a href={selected.source.url} target="_blank" rel="noreferrer">{selected.source.name}<ExternalLink size={12}/></a>:<span className="muted small">{selected.source.name} · 未独立核验</span>}<small>核验 {selected.source.verifiedAt}</small></div>{selected.category==='custom'&&<button className="text-button" style={{marginTop:12,marginRight:16}} onClick={()=>{setDrawerOpen(false);setEditing(selected);setModal(true);}}><Settings2 size={13}/>编辑事件</button>}{selected.category==='custom'&&<button className="delete-event" onClick={()=>{workspace.deleteCustomEvent(selected.id);setSelectedId('');setDrawerOpen(false);setToast('已移入回收站，可在复盘页恢复');}}><Trash2 size={13}/>删除自定义事件</button>}
      </div></>:<Empty text="选择一个事件，查看三阶段观察窗口"/>}</aside></>}</div>
    </>}
    {nav==='seasonality'&&<SeasonalityAtlasPanel year={year} today={today} updateIndex={updateIndex} onChangeYear={y=>{const next=`${y}-${month.slice(5,7)}-01`;setMonth(next);setDate(next);setRangeAnchor(next);}} onOpenEvent={e=>{setNav('calendar');setView('month');setRangeAnchor(e.date);setMonth(e.date.slice(0,7)+'-01');openEvent(e,e.date);}}/>}
    {nav==='indices'&&<IndexRulesPanel year={year} onOpenEvent={e=>{setNav('calendar');setView('month');setRangeAnchor(e.date);setMonth(e.date.slice(0,7)+'-01');openEvent(e,e.date);}}/>}
    {nav==='companies'&&<CorporateMonitorPanel today={today} onOpenEvent={e=>{setNav('calendar');setView('month');setRangeAnchor(e.date);setMonth(e.date.slice(0,7)+'-01');openEvent(e,e.date);}} onFilterTicker={(ticker,targetMonth)=>{setNav('calendar');setView('month');setCategory('all');setSearch(ticker);setAssetFilter('all');setHighOnly(false);setStarOnly(false);setUpdatedOnly(false);const next=events.find(e=>e.date>=today&&e.symbols.includes(ticker));const target=targetMonth&&/^20[2-3]\d-(0[1-9]|1[0-2])$/.test(targetMonth)?targetMonth+'-01':next?.date||today;setDate(target);setMonth(target.slice(0,7)+'-01');setRangeAnchor(target);}}/>}
    {nav==='clock'&&<ClockPanel date={date} timezone={timezone}/>}<div hidden={nav!=='forensics'}><ForensicsPanel/></div><div hidden={nav!=='risk'}><RiskPanel/></div>{nav==='sources'&&<><SyncDetails sync={sync}/><section className="panel periodic-coverage"><h2>新增周期事件 · 覆盖与来源</h2><p>核验日期 {PERIODIC_COVERAGE.verifiedAt}。{PERIODIC_COVERAGE.note}</p><div className="periodic-groups">{PERIODIC_GROUPS.map(g=><article key={g.id}><h3>{g.name}</h3><p>{g.coverage}</p><a href={g.source.url} target="_blank" rel="noreferrer">{g.source.name} <ExternalLink size={13}/></a></article>)}</div><h3>待补充的数据覆盖</h3><ul>{PERIODIC_COVERAGE.gaps.map(g=><li key={g}>{g}</li>)}</ul></section><SourcesPanel/></>}<div hidden={nav!=='reminders'}><ReminderCenter events={reminderEvents} today={today} changes={[...(sync.snapshot?.changes||[]),...catalystScan.snapshot.changes].sort((a,b)=>b.at.localeCompare(a.at))} reviewedIds={reviewedIds} onUnreadChange={setUnreadReminderCount} onOpen={(e,d)=>{setNav('calendar');setMonth((d||e.date).slice(0,7)+'-01');openEvent(e,d||e.date);}}/></div>
    {nav==='rules'&&<section className="workspace-panel"><div className="section-intro"><h2>从日期到观察窗口</h2><p>规则计算美股交易日窗口；资金方向和历史胜率不作为已验证事实。</p></div><div className="rules-grid">{events.filter(e=>e.date.startsWith(String(year))).filter((e,i,a)=>a.findIndex(x=>(x.ruleId||x.title)===(e.ruleId||e.title))===i).map(e=><article className="panel rule-card" key={e.id}><span className={`badge ${cats[e.category].color}`}>{certs[e.certainty]}</span><h3>{e.title}</h3><p>{e.description}</p><div className="rule-phases"><span>T−N {e.stages.before.start}</span><ArrowRight size={12}/><span>T₀ {e.date}</span><ArrowRight size={12}/><span>T+N {e.stages.after.end}</span></div><button className="text-button" onClick={()=>{setMonth(e.date.slice(0,7)+'-01');openEvent(e,e.date);setNav('calendar');}}>在日历查看 <ArrowRight size={13}/></button></article>)}</div></section>}
    {nav==='briefing'&&<PreMarketBriefing updateIndex={updateIndex} onOpenTicker={ticker=>navigate('temperature',{ticker})} onOpenCalendarSearch={(q,d)=>{navigate('calendar');setSearch(q);setCategory('all');setImportanceFilter('all');if(d&&/^\d{4}-\d{2}-\d{2}$/.test(d)){setDate(d);setMonth(d.slice(0,7)+'-01');setRangeAnchor(d);}}} onOpenPushSettings={()=>navigate('push')}/>}
    {nav==='push'&&<AlertPushCenter/>}
    {nav==='catalysts'&&<CatalystPanel key={`${routeQuery.kind||'all'}-${routeQuery.q||''}`} scan={catalystScan} today={today} initialKind={routeQuery.kind} initialKeyword={routeQuery.q} onOpenPushSettings={()=>navigate('push')} onOpenEvent={event=>{setNav('calendar');openEvent(toCatalystCalendarEvent(event),event.date);}}/>}
    {nav==='temperature'&&<CloudTemperatureResearch initialTicker={routeQuery.ticker} onSelectTicker={ticker=>{const params=ticker?'?'+new URLSearchParams({ticker}).toString():'';window.history.replaceState(null,'','#temperature'+params);}} onOpenCalendar={ticker=>{navigate('calendar');setSearch(ticker);setCategory('all');setImportanceFilter('all');setHighOnly(false);setStarOnly(false);setUpdatedOnly(false);setAssetFilter('all');}} onOpenReview={ticker=>navigate('review',{ticker})}/>}
    {nav==='review'&&<section className="workspace-panel"><CloudEventReview events={events} records={store.records} symbols={store.symbols} updateIndex={updateIndex} initialTicker={routeQuery.ticker} initialEventId={routeQuery.event} initialFrom={routeQuery.from} initialTo={routeQuery.to} onOpenEvent={event=>{navigate('calendar');openEvent(event,event.date);}} onRecordChange={(eventId,patch)=>setStore(previous=>({...previous,records:{...previous.records,[eventId]:{...(previous.records[eventId]||emptyRecord),...patch}}}))}/><details className="cloud-review-backups"><summary>研究备份、导入与恢复</summary><StorageTools workspace={workspace}/><div className="panel review-toolbar"><div><h2>观察留痕，结论可复核</h2><p>已关注 {Object.values(store.records).filter(r=>r.starred).length} 个事件 · 已记录 {Object.values(store.records).filter(r=>r.note).length} 条笔记</p></div><div className="heading-actions"><button className="button secondary" onClick={()=>{download('ICMF-研究备份.json',JSON.stringify(store,null,2),'application/json');setToast('备份已导出');}}><ArrowDownToLine size={14}/>导出备份</button><button className="button secondary" onClick={()=>importRef.current?.click()}><Upload size={14}/>导入备份</button><input type="file" accept="application/json,.json" hidden ref={importRef} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!isWorkspaceBackup(data))throw Error();workspace.checkpoint('导入备份前');setStore(s=>({...s,records:{...data.records,...s.records},custom:[...s.custom,...data.custom.filter((c:CalendarEvent)=>!s.custom.some(x=>x.id===c.id))],symbols:[...new Set([...s.symbols,...data.symbols] as string[])]}));setToast('备份已合并，现有记录保留');}catch{setToast('备份格式无效，现有数据未修改');}e.target.value='';}}/></div></div></details></section>}
    <footer className="app-footer"><span>ICMF · Institutional Calendar & Market Forensics</span><span>研究辅助 · 不生成买卖指令</span></footer>
   </main>
  </div>
  {modal&&<EventModal date={date} event={editing} onClose={()=>setModal(false)} onSave={e=>{setSearch('');setCategory('all');setAssetFilter('all');setHighOnly(false);setStarOnly(false);setImportanceFilter('all');setStore(s=>({...s,custom:s.custom.some(item=>item.id===e.id)?s.custom.map(item=>item.id===e.id?e:item):[...s.custom,e]}));setModal(false);setNav('calendar');setMonth(e.date.slice(0,7)+'-01');openEvent(e,e.date);setToast(editing?'自定义事件已更新':'自定义事件已添加');}}/>}
  {toast&&<div className="toast" role="status"><Check size={16}/>{toast}</div>}
 </div>;
}
function Empty({text}:{text:string}) {return <div className="empty-state"><CalendarDays size={30}/><p>{text}</p></div>;}
function EventModal({date,event,onClose,onSave}:{date:string;event?:CalendarEvent;onClose:()=>void;onSave:(e:CalendarEvent)=>void}){
 const [title,setTitle]=useState(event?.title||'');const [day,setDay]=useState(event?.date||date);const [time,setTime]=useState(event?.time||'');const [description,setDescription]=useState(event?.description||'');const [before,setBefore]=useState(event?Math.max(1,Math.abs(tradingDayDistance(event.date,event.stages.before.start))):3);const [after,setAfter]=useState(event?Math.max(1,tradingDayDistance(event.date,event.stages.after.end)):3);const [source,setSource]=useState(event?.source.url||'');const [symbols,setSymbols]=useState(event?.symbols.join(', ')||'');const [importance,setImportance]=useState<1|2|3|4|5>(event?getEventPriority(event,todayET()).stars:3);const [error,setError]=useState('');const [timeHint,setTimeHint]=useState('');
 useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};document.addEventListener('keydown',handler);const prev=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.removeEventListener('keydown',handler);document.body.style.overflow=prev;};},[onClose]);
 return <div className="modal-backdrop" onClick={onClose}><form className="event-modal panel" role="dialog" aria-modal="true" aria-label="新建研究事件" onClick={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();setError('');try{if(!title.trim())throw new Error('请输入事件名称');if(time)inspectEventTime(day,time);}catch(error){setError(error instanceof Error?error.message:'日期或时间无效');return;}const parsedSymbols=symbols.toUpperCase().split(/[\s,，]+/).filter(Boolean);if(parsedSymbols.some(x=>! /^[A-Z0-9.^=-]{1,12}$/.test(x))){setError('资产代码格式无效');return;}const make=(start:string,end:string,name:string)=>({start,end,title:name,description:description||'手动研究事件，等待后续证据。',checks:['核实事件时间与原始来源','记录相关指标及其时间，验证假设是否成立']});onSave({id:event?.id||'custom-'+crypto.randomUUID(),title:title.trim(),date:day,time:time||undefined,category:'custom',impact:importance>=4?'high':importance<=2?'low':'medium',importance,certainty:'user',source:{name:source?'用户提供来源':'手动研究记录',url:source||'',verifiedAt:todayET()},description:description||'个人研究事件。尚未独立核验。',symbols:[...new Set(parsedSymbols)],stages:{before:make(addTradingDays(day,-before),addTradingDays(day,-1),'事件前证据收集'),during:make(day,day,'事件当日观察'),after:make(addTradingDays(day,1),addTradingDays(day,after),'事件后复盘与证伪')}});}}><div className="modal-heading"><div><div className="eyebrow">PERSONAL RESEARCH EVENT</div><h2>{event?'编辑研究事件':'新建研究事件'}</h2></div><button type="button" aria-label="关闭新建事件" onClick={onClose}><X size={20}/></button></div><label className="field">事件名称<input autoFocus required maxLength={80} value={title} onChange={e=>setTitle(e.target.value)} placeholder="例如：某公司财报 / 回购政策核验"/></label><div className="form-grid"><label className="field">日期（美东）<input type="date" required min="2025-01-01" max="2030-12-31" value={day} onChange={e=>setDay(e.target.value)}/></label><label className="field">时间（可选，美东）<input type="time" value={time} onChange={e=>{setTime(e.target.value);try{setTimeHint(e.target.value?(inspectEventTime(day,e.target.value).message||''):'');}catch(error){setTimeHint(error instanceof Error?error.message:'时间无效');}}}/></label><label className="field">提前观察（交易日）<input type="number" min={1} max={60} required value={before} onChange={e=>setBefore(Number(e.target.value))}/></label><label className="field">事后验证（交易日）<input type="number" min={1} max={60} required value={after} onChange={e=>setAfter(Number(e.target.value))}/></label></div><label className="field">来源链接（可选）<input type="url" pattern="https://.*" value={source} onChange={e=>setSource(e.target.value)} placeholder="https://…"/></label><label className="field">研究重要性<select aria-label="研究重要性" value={importance} onChange={e=>setImportance(Number(e.target.value) as 1|2|3|4|5)}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{'★'.repeat(n)} · {n}星</option>)}</select></label><label className="field">关联资产代码<input value={symbols} onChange={e=>setSymbols(e.target.value)} placeholder="例如：QQQ, META，以逗号分隔"/></label>{timeHint&&<p className="notice">{timeHint}</p>}{error&&<p role="alert" className="notice danger">{error}</p>}<label className="field">观察假设<textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="记录需要验证的机制与指标"/></label><p className="muted small">观察窗口按美股交易日计算端点，期间可能包含周末。手动事件不视为已核验官方日程。</p><div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>取消</button><button className="button primary" type="submit"><Plus size={15}/>{event?'保存修改':'添加到日历'}</button></div></form></div>;
}
