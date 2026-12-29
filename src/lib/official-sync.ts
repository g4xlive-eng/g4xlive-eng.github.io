'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {CalendarEvent,EventStage} from '../types';
import {addTradingDays} from './calendar';

export type OfficialKind='cpi'|'nfp'|'fomc'|'qra'|'borrowing';
export interface OfficialEvent {id:string;sourceId:string;kind:OfficialKind;title:string;date:string;time?:string;status:'scheduled'|'cancelled';source:{name:string;url:string;verifiedAt:string};referencePeriod?:string;previousDate?:string;updatedAt?:string;changeKind?:'added'|'updated'|'rescheduled'|'cancelled'}
export interface OfficialSource {id:string;name:string;url:string;status:'ok'|'error'|'never';lastSuccessAt:string|null;lastAttemptAt:string|null;error?:string;coverageStart?:string;coverageEnd?:string;count:number}
export interface ScheduleChange {id:string;eventId:string;title:string;kind:'added'|'rescheduled'|'cancelled';oldDate?:string;newDate:string;at:string}
export interface OfficialSnapshot {sources:OfficialSource[];events:OfficialEvent[];changes:ScheduleChange[];updatedAt:string|null;durable:boolean}
export type SyncedCalendarEvent=CalendarEvent&{providerEventId?:string;scheduleStatus?:'scheduled'|'cancelled';previousDate?:string;syncedAt?:string;updatedAt?:string;changeKind?:'added'|'updated'|'rescheduled'|'cancelled'};
const localKey='icmf-official-snapshot-v1';

function dateValid(s:unknown):s is string{return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;}
export function isOfficialSnapshot(v:unknown):v is OfficialSnapshot{
 if(!v||typeof v!=='object')return false;const x=v as OfficialSnapshot;
 return Array.isArray(x.sources)&&Array.isArray(x.events)&&Array.isArray(x.changes)&&x.events.every(e=>typeof e.id==='string'&&['cpi','nfp','fomc','qra','borrowing'].includes(e.kind)&&dateValid(e.date)&&['scheduled','cancelled'].includes(e.status)&&typeof e.source?.url==='string'&&e.source.url.startsWith('https://')&&dateValid(e.source.verifiedAt))&&x.sources.every(s=>typeof s.id==='string'&&['ok','error','never'].includes(s.status)&&typeof s.count==='number');
}
function kindOf(e:CalendarEvent):OfficialKind|null{
 if(e.id.startsWith('cpi-')||e.ruleId==='cpi')return 'cpi';
 if(e.id.startsWith('nfp-')||e.ruleId==='nfp')return 'nfp';
 if(e.id.startsWith('fomc-')||e.ruleId==='fomc')return 'fomc';
 if(e.id.startsWith('treasury-qra-'))return e.title.includes('借款')?'borrowing':'qra';
 return null;
}
function periodOf(e:CalendarEvent,kind:OfficialKind){
 if(kind==='cpi'||kind==='nfp'){const d=new Date(`${e.date.slice(0,7)}-01T12:00:00Z`);d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,7);}
 return kind==='fomc'?e.date.slice(0,7):`${e.date.slice(0,4)}-Q${Math.ceil(Number(e.date.slice(5,7))/3)}`;
}
function makeStage(start:string,end:string,title:string,description:string,checks:string[]):EventStage{return{start,end,title,description,checks};}
function stagesFor(e:OfficialEvent,template?:CalendarEvent):CalendarEvent['stages']{
 const before=e.kind==='fomc'?5:e.kind==='cpi'||e.kind==='nfp'?2:3;
 const after=e.kind==='cpi'?2:3;
 return{
 before:makeStage(addTradingDays(e.date,-before),addTradingDays(e.date,-1),template?.stages.before.title||'T−N · 提前观察',template?.stages.before.description||'核对官方发布时间、市场预期和事件前基线；不根据日程推断资金方向。',template?.stages.before.checks||['核对原始来源与发布时间','保留价格、预期和波动率基线']),
 during:makeStage(e.date,e.date,template?.stages.during.title||'T₀ · 事件执行',template?.stages.during.description||'分别记录已发布事实和市场反应，保留原始证据。',template?.stages.during.checks||['核实原文、前值与修订','记录收益率和指数的同步反应']),
 after:makeStage(addTradingDays(e.date,1),addTradingDays(e.date,after),template?.stages.after.title||'T+N · 事后验证',template?.stages.after.description||'对照事件前假设核验持续性，保留反向和未触发样本。',template?.stages.after.checks||['对照事件前基线复盘','检查假设是否失效']),
 };
}
/** Keep the original local event id when matching reviewed baseline data.
 * Provider identity is separate from its mutable date. Cancellation is retained
 * as a visible event, never silently interpreted as a trading-day exclusion. */
export function mergeOfficialEvents(snapshot:OfficialSnapshot|null,baseEvents:CalendarEvent[]):SyncedCalendarEvent[]{
 if(!snapshot?.events.length)return baseEvents;
 const result:SyncedCalendarEvent[]=[...baseEvents],used=new Set<string>();
 for(const provider of snapshot.events){
  const candidates=result.map((event,index)=>({event,index})).filter(x=>kindOf(x.event)===provider.kind&&!used.has(x.event.id));
  const fedIdentity=provider.id.match(/^fed-fomc-(\d{4})-(\d{2})$/);
  const fedOriginalId=fedIdentity?baseEvents.filter(e=>kindOf(e)==='fomc'&&e.date.startsWith(fedIdentity[1])).sort((a,b)=>a.date.localeCompare(b.date))[Number(fedIdentity[2])-1]?.id:undefined;
  const fedOriginal=candidates.find(x=>x.event.id===fedOriginalId);
  const existing=candidates.find(x=>x.event.providerEventId===provider.id)
   ||fedOriginal
   ||candidates.find(x=>provider.previousDate&&x.event.date===provider.previousDate)
   ||candidates.find(x=>x.event.date===provider.date)
   ||candidates.find(x=>provider.referencePeriod&&periodOf(x.event,provider.kind)===provider.referencePeriod);
  const template=existing?.event;
  const event:SyncedCalendarEvent={
   ...(template||{}),id:template?.id||`official-${provider.id}`,title:provider.title,date:provider.date,time:provider.time||template?.time,
   category:'macro',impact:'high',certainty:'official',source:provider.source,
   description:template?.description||'从官方原始日程同步。结果、预期值与实际市场反应需另行核验。',
   stages:stagesFor(provider,template),symbols:template?.symbols||['SPY','QQQ','VIX'],ruleId:template?.ruleId||provider.kind,
   providerEventId:provider.id,scheduleStatus:provider.status,previousDate:provider.previousDate||(template&&template.date!==provider.date?template.date:undefined),syncedAt:provider.source.verifiedAt,
   ...(provider.updatedAt?{updatedAt:provider.updatedAt}:{}),
   ...(provider.changeKind?{changeKind:provider.changeKind}:{}),
  };
  if(existing)result[existing.index]=event;else result.push(event);used.add(event.id);
 }
 return result.sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||''));
}

const IS_STATIC_SYNC=process.env.NEXT_PUBLIC_STATIC_HOST==='true';

export function useOfficialSync(){
 const [snapshot,setSnapshot]=useState<OfficialSnapshot|null>(null),[loading,setLoading]=useState(true),[refreshing,setRefreshing]=useState(false),[error,setError]=useState('');
 const active=useRef(false),mounted=useRef(true);
 const load=useCallback(async(force=false)=>{
  if(active.current)return;active.current=true;if(force)setRefreshing(true);
  try{
   let response:Response;
   if(IS_STATIC_SYNC){
    response=await fetch(`/api-static/calendar.json?t=${Date.now()}`,{cache:'no-store',signal:AbortSignal.timeout(20000)});
   }else{
    response=await fetch(force?'/api/calendar/refresh':'/api/calendar',{method:force?'POST':'GET',cache:'no-store',signal:AbortSignal.timeout(45000),headers:force?{'Content-Type':'application/json'}:undefined});
    if(response.status===404||response.status===405)response=await fetch(`/api-static/calendar.json?t=${Date.now()}`,{cache:'no-store',signal:AbortSignal.timeout(20000)});
   }
   const data=await response.json();if(!response.ok)throw new Error(data.error||`同步接口 ${response.status}`);if(!isOfficialSnapshot(data))throw new Error('日程响应结构异常，保留现有快照');
   if(mounted.current){setSnapshot(data);setError('');try{localStorage.setItem(localKey,JSON.stringify(data));}catch{/* source cache is optional; user notes use protected storage */}}
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:'官方日程同步失败，使用已有快照');}
  finally{active.current=false;if(mounted.current){setLoading(false);setRefreshing(false);}}
 },[]);
 useEffect(()=>{mounted.current=true;try{const raw=localStorage.getItem(localKey);if(raw){const data=JSON.parse(raw);if(isOfficialSnapshot(data))setSnapshot(data);}}catch{/* corrupt optional cache never affects private notes */}void load();const timer=setInterval(()=>{if(document.visibilityState==='visible')void load();},30*60*1000);return()=>{mounted.current=false;clearInterval(timer);};},[load]);
 return{snapshot,loading,refreshing,error,refresh:()=>load(true)};
}

export function sourceCoverageMessage(snapshot:OfficialSnapshot|null,start:string,end:string){
 if(!snapshot)return '官方同步尚未成功，当前显示已核验静态快照。';
 const issues=snapshot.sources.filter(s=>s.status!=='ok').map(s=>`${s.id.toUpperCase()} ${s.lastSuccessAt?'沿用上次成功快照':'尚未同步成功'}`);
 const fed=snapshot.sources.find(s=>s.id==='fed');if(fed?.coverageEnd&&end>fed.coverageEnd)issues.push(`FOMC仅覆盖至${fed.coverageEnd}`);
 const bls=snapshot.sources.find(s=>s.id==='bls');if(bls?.coverageEnd&&end>bls.coverageEnd)issues.push(`CPI/就业同步仅覆盖至${bls.coverageEnd}`);
 if(start<'2025-01-01')issues.push('所选历史区间未完整收录');
 return issues.length?issues.join('；'):'已展示官方同步快照；其他规则仍按交易日推算，远期与临时变更需复核。';
}
