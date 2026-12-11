import type { ArchivedAnalysis, ReviewSnapshot, ReviewStock } from '../shared/review-types';
import { getRegularSessionContext, isUsTradingDate, shiftCalendarDate } from '../shared/us-trading-calendar';
import type { CalendarEvent } from '../../types/index';


export type ReviewEvent = CalendarEvent & { eventClusterId?: string; scheduleStatus?: string };
export type ReviewStatus = 'upcoming' | 'cancelled' | 'hypothesis' | 'awaiting-data' | 'partial' | 'available' | 'unknown';
export interface ReviewEvidence { asOf:string;generatedAt:string;scoringVersion:string;provider:string;stockPrice:number|null;benchmarkPrice:number|null;temperature:number|null }
export interface EventReviewNode {
  horizon:1|3|5; targetDate:string|null; completed:boolean|null;
  status:'pending'|'missing'|'partial'|'available'|'unsupported'|'ineligible';
  stockReturnPct:number|null; benchmarkReturnPct:number|null; relativeReturnPp:number|null; temperatureDelta:number|null;
  baseline:ReviewEvidence|null; target:ReviewEvidence|null; missing:string[];
}
export interface EventReviewResult {
  eventId:string;eventClusterId:string;title:string;date:string;time?:string;certainty:CalendarEvent['certainty'];ticker:string;
  evaluatedAt:string;completedThrough:string|null;baselineDate:string|null;baselineRule:string;
  status:ReviewStatus;notice:string;nodes:EventReviewNode[];
}
function validDate(date:string) { return /^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(`${date}T12:00:00Z`).toISOString().slice(0,10)===date; }
function finite(value:unknown):value is number { return typeof value==='number'&&Number.isFinite(value); }
function positive(value:unknown):value is number { return finite(value)&&value>0; }
function round(value:number) { return Math.round(value*10000)/10000; }
export function nextReviewTradingDate(date:string, count=1):string|null {
  if(!validDate(date)||!Number.isInteger(count)||count<1)return null;
  let current=date,remaining=count;
  for(let i=0;i<count*8+14;i++){current=shiftCalendarDate(current,1);const trading=isUsTradingDate(current);if(trading===null)return null;if(trading&&--remaining===0)return current;}
  return null;
}
export function previousReviewTradingDate(date:string):string|null {
  if(!validDate(date))return null;let current=date;
  for(let i=0;i<14;i++){current=shiftCalendarDate(current,-1);const trading=isUsTradingDate(current);if(trading===null)return null;if(trading)return current;}
  return null;
}
export function completedReviewDate(now:Date):string|null {
  if(!Number.isFinite(now.getTime()))return null;const session=getRegularSessionContext(now);
  if(!session.calendarKnown)return null;
  return isUsTradingDate(session.dateKey)===true&&session.minutes<session.closeMinutes?previousReviewTradingDate(session.dateKey):session.expectedDate;
}
export function eventReviewBaseline(event:ReviewEvent):{date:string|null;rule:string} {
  if(!validDate(event.date)||isUsTradingDate(event.date)===null)return {date:null,rule:'交易日历或事件日期无法核验'};
  const validTime=event.time&&/^([01]\d|2[0-3]):[0-5]\d$/.test(event.time);
  const minutes=validTime?Number(event.time!.slice(0,2))*60+Number(event.time!.slice(3)):null;
  const close=getRegularSessionContext(new Date(`${event.date}T17:00:00Z`)).closeMinutes;
  if(isUsTradingDate(event.date)===true&&minutes===null&&event.corporate?.session==='after-close')return {date:event.date,rule:'官方明确盘后但未给分钟，基准取事件日已完成常规盘收盘'};
  if(isUsTradingDate(event.date)===true&&minutes!==null&&minutes>=close)return {date:event.date,rule:'明确时刻在当日收盘或之后，基准取事件日已完成常规盘收盘'};
  return {date:previousReviewTradingDate(event.date),rule:minutes===null?'未提供可核验时刻，保守取事件日前一个完整常规盘收盘':'事件在收盘前或非交易日，基准取事件日前一个完整常规盘收盘'};
}
function eligibleArchive(item:ArchivedAnalysis,date:string,now:Date):boolean {
  const snapshot=item.snapshot;
  if(snapshot.policy!=='COMPLETED_REGULAR_SESSION_ONLY'||snapshot.isIntraday||snapshot.analysisAsOf!==date||!validDate(date))return false;
  const generated=Date.parse(snapshot.generatedAt);if(!Number.isFinite(generated)||generated>now.getTime())return false;
  const completed=completedReviewDate(new Date(generated));return completed!==null&&completed>=date;
}
function evidence(history:ArchivedAnalysis[],date:string|null,ticker:string,now:Date,preferredVersion?:string):ReviewEvidence|null {
  if(!date)return null;
  const rows=history.filter(item=>eligibleArchive(item,date,now)).sort((a,b)=>Number(b.scoringVersion===preferredVersion)-Number(a.scoringVersion===preferredVersion)||b.snapshot.generatedAt.localeCompare(a.snapshot.generatedAt));
  // Choose an exact-date stock quote from one immutable snapshot; benchmark
  // and temperature cannot be borrowed from another day or another payload.
  const item=rows.find(row=>row.snapshot.stocks.some(stock=>stock.ticker===ticker&&stock.asOf===date));if(!item)return null;
  const stock=item.snapshot.stocks.find(stock=>stock.ticker===ticker&&stock.asOf===date)!;
  const benchmark=item.snapshot.stocks.find(stock=>stock.ticker==='SPY'&&stock.asOf===date);
  const version=typeof item.scoringVersion==='string'?item.scoringVersion:'legacy-v1';
  const consistentVersion=!item.snapshot.scoringVersion||item.snapshot.scoringVersion===version;
  return {asOf:date,generatedAt:item.snapshot.generatedAt,scoringVersion:consistentVersion?version:'version-conflict',provider:item.snapshot.provider||'已归档常规盘快照',stockPrice:positive(stock.price)?stock.price:null,benchmarkPrice:positive(benchmark?.price)?benchmark!.price:null,temperature:consistentVersion&&finite(stock.temperature)&&stock.temperature>=0&&stock.temperature<=100?stock.temperature:null};
}
export function buildEventReview(event:ReviewEvent,ticker:string,history:ArchivedAnalysis[],now=new Date()):EventReviewResult {
  const completedThrough=completedReviewDate(now),baseline=eventReviewBaseline(event);
  const session=Number.isFinite(now.getTime())?getRegularSessionContext(now):null;
  const upcoming=!!session&&(event.date>session.dateKey||(event.date===session.dateKey&&!!event.time&&/^([01]\d|2[0-3]):[0-5]\d$/.test(event.time)&&session.minutes<Number(event.time.slice(0,2))*60+Number(event.time.slice(3))));
  const ineligible=event.scheduleStatus==='cancelled'?'cancelled':event.certainty==='inferred'||event.certainty==='user'?'hypothesis':!validDate(event.date)||!completedThrough||!baseline.date?'unknown':upcoming?'upcoming':null;
  const base=ineligible?null:evidence(history,baseline.date,ticker,now);
  const nodes:EventReviewNode[]=([1,3,5] as const).map(horizon=>{
    const targetDate=nextReviewTradingDate(event.date,horizon);
    const completed=targetDate&&completedThrough?targetDate<=completedThrough:null;
    const node:EventReviewNode={horizon,targetDate,completed,status:'missing',stockReturnPct:null,benchmarkReturnPct:null,relativeReturnPp:null,temperatureDelta:null,baseline:base,target:null,missing:[]};
    if(ineligible){node.status=ineligible==='upcoming'?'pending':ineligible==='unknown'?'unsupported':'ineligible';node.missing=[ineligible==='upcoming'?'事件尚未发生，等待完整常规盘':ineligible==='cancelled'?'日程已取消':ineligible==='hypothesis'?'研究假设或手动日程尚非独立核验事实响应':'日期或交易日历无法核验'];return node;}
    if(!targetDate||completed===null){node.status='unsupported';node.missing=['目标交易日无法核验'];return node;}
    if(!completed){node.status='pending';node.missing=[`等待 ${targetDate} 完整常规盘收盘`];return node;}
    const target=evidence(history,targetDate,ticker,now,base?.scoringVersion);node.target=target;
    if(!base)node.missing.push(`缺少 ${baseline.date} 的 ${ticker} 已归档收盘快照`);
    if(!target)node.missing.push(`缺少 ${targetDate} 的 ${ticker} 已归档收盘快照`);
    if(base&&target){
      if(base.stockPrice!==null&&target.stockPrice!==null)node.stockReturnPct=round((target.stockPrice/base.stockPrice-1)*100);else node.missing.push('个股基准/目标价格缺失或无效');
      if(base.benchmarkPrice!==null&&target.benchmarkPrice!==null)node.benchmarkReturnPct=round((target.benchmarkPrice/base.benchmarkPrice-1)*100);else node.missing.push('缺少同一归档截点的SPY基准/目标价格，相对收益待验证');
      if(node.stockReturnPct!==null&&node.benchmarkReturnPct!==null)node.relativeReturnPp=round(node.stockReturnPct-node.benchmarkReturnPct);
      const versionValid=base.scoringVersion===target.scoringVersion&&!['legacy-v1','version-conflict',''].includes(base.scoringVersion);
      if(versionValid&&base.temperature!==null&&target.temperature!==null)node.temperatureDelta=round(target.temperature-base.temperature);else node.missing.push(versionValid?'基准或目标技术温度缺失':'评分版本不同、未知或存在冲突，温差不计算');
    }
    const values=[node.stockReturnPct,node.benchmarkReturnPct,node.relativeReturnPp,node.temperatureDelta];node.status=values.every(value=>value!==null)?'available':values.some(value=>value!==null)?'partial':'missing';return node;
  });
  const status:ReviewStatus=ineligible||(nodes.every(node=>node.status==='available')?'available':nodes.some(node=>node.status==='available'||node.status==='partial')?'partial':'awaiting-data');
  const notices:Record<ReviewStatus,string>={upcoming:'事件尚未发生，事实响应保持待验证。',cancelled:'官方日程已取消，不生成事实响应。',hypothesis:'研究假设/手动日程仅保留假设复盘，不作为已核验事实响应。',unknown:'事件日期或交易日历未知，暂不计算。','awaiting-data':'尚无足够已归档完整常规盘证据；缺失保持待验证。',partial:'部分节点或指标有完整证据，其余保持待验证。',available:'各节点具备同日期完整常规盘与同版本温度证据。'};
  return {eventId:event.id,eventClusterId:event.eventClusterId||event.id,title:event.title,date:event.date,time:event.time,certainty:event.certainty,ticker,evaluatedAt:now.toISOString(),completedThrough,baselineDate:baseline.date,baselineRule:baseline.rule,status,notice:`${notices[status]} 结果是事件前后观察，不自动归因为该事件。`,nodes};
}

