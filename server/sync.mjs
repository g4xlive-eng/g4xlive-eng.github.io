// Official public schedules only. No quotes, institution positions or trading signals.
export const SOURCE_DEFINITIONS = [
  {id:'bls',name:'BLS · CPI / 就业日程',url:'https://www.bls.gov/schedule/news_release/bls.ics'},
  {id:'fed',name:'Federal Reserve · FOMC',url:'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'},
  {id:'treasury',name:'US Treasury · Quarterly Refunding',url:'https://home.treasury.gov/policy-issues/financing-the-government/quarterly-refunding/most-recent-quarterly-refunding-documents/'},
];
const SIX_HOURS=6*60*60*1000, ERROR_RETRY=15*60*1000;
const localRows=new Map();
let inFlight=null;
const months={january:1,jan:1,february:2,feb:2,march:3,mar:3,april:4,apr:4,may:5,june:6,jun:6,july:7,jul:7,august:8,aug:8,september:9,sep:9,sept:9,october:10,oct:10,november:11,nov:11,december:12,dec:12};
const pad=n=>String(n).padStart(2,'0');
const isoDate=(y,m,d)=>`${y}-${pad(m)}-${pad(d)}`;
function validDate(value){return /^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
const clean=s=>String(s).replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/[\u200b\ufeff]/g,'').replace(/\s+/g,' ').trim();
const sourceFor=(id,now)=>{const s=SOURCE_DEFINITIONS.find(x=>x.id===id);return {name:s.name,url:s.url,verifiedAt:now.slice(0,10)};};
const titleFor=kind=>({cpi:'美国 CPI 发布',nfp:'美国非农就业报告',fomc:'FOMC 利率决议',qra:'QRA 季度再融资公告',borrowing:'财政部季度借款估计'}[kind]);
function event(spec,sourceId,now){
  if(!validDate(spec.date))throw new Error('来源包含无效日期');
  return {...spec,sourceId,title:titleFor(spec.kind),status:spec.status||'scheduled',source:sourceFor(sourceId,now)};
}
function unescapeICS(value){return value.replace(/\\[nN]/g,'\n').replace(/\\([,;\\])/g,'$1');}
function icsWall(value,params=''){
  const m=value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(?:\d{2})?(Z)?)?$/);
  if(!m)throw new Error('不支持的 ICS 日期格式');
  let date=`${m[1]}-${m[2]}-${m[3]}`,time=m[4]?`${m[4]}:${m[5]}`:undefined;
  if(m[6]){
    const d=new Date(`${date}T${time}:00Z`);
    const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));
    date=`${p.year}-${p.month}-${p.day}`;time=`${p.hour}:${p.minute}`;
  }else if(params.includes('TZID=')&&!/TZID=(?:"?America\/New_York"?|"?US[-/]Eastern"?)(?:;|$)/i.test(params))throw new Error('ICS 包含未支持的时区');
  if(!validDate(date)||time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new Error('ICS 日期时间无效');
  return {date,time};
}
export function parseBLSCalendar(text,now=new Date().toISOString()){
  if(!/BEGIN:VCALENDAR/.test(text)||!/END:VCALENDAR/.test(text))throw new Error('BLS未返回完整iCalendar，保留上次快照');
  const blocks=text.replace(/\r?\n[ \t]/g,'').match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g)||[];
  const events=[];
  for(const block of blocks){
    const fields={};
    for(const line of block.split(/\r?\n/)){const colon=line.indexOf(':');if(colon<0)continue;const key=line.slice(0,colon).split(';')[0].toUpperCase();fields[key]={value:unescapeICS(line.slice(colon+1)),params:line.slice(0,colon)};}
    const summary=fields.SUMMARY?.value||'',description=fields.DESCRIPTION?.value||'';
    const kind=/\bConsumer Price Index\b/i.test(summary)?'cpi':/\bEmployment Situation\b/i.test(summary)?'nfp':null;
    if(!kind)continue;
    if(!fields.DTSTART)throw new Error('目标发布缺少DTSTART');
    const wall=icsWall(fields.DTSTART.value,fields.DTSTART.params);
    const ref=(`${summary} ${description}`).match(/\b(?:for\s+)?(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i);
    const referencePeriod=ref?`${ref[2]}-${pad(months[ref[1].toLowerCase()])}`:undefined;
    const uid=fields.UID?.value?.trim();
    if(!referencePeriod&&!uid)throw new Error('目标发布缺少稳定UID或统计期');
    const volatileUuid=!referencePeriod&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uid||'');
    const id=referencePeriod?`bls-${kind}-${referencePeriod}`:volatileUuid?`bls-${kind}-date-${wall.date}`:`bls-${kind}-uid-${encodeURIComponent(uid)}`;
    events.push(event({id,kind,...wall,referencePeriod,providerUid:uid,status:fields.STATUS?.value?.toUpperCase()==='CANCELLED'?'cancelled':'scheduled'},'bls',now));
  }
  if(!events.length)throw new Error('BLS未发现CPI/就业日程，保留上次快照');
  if(events.length>120)throw new Error('BLS目标事件数异常');
  return dedupe(events);
}
export function parseFedCalendar(html,now=new Date().toISOString()){
  const headings=[...html.matchAll(/<h[234][^>]*>[\s\S]*?(20\d{2})\s+FOMC Meetings[\s\S]*?<\/h[234]>/gi)];
  const events=[];
  for(let i=0;i<headings.length;i++){
    const heading=headings[i],year=Number(heading[1]);
    if(year<2020||year>2100)continue;
    const section=html.slice(heading.index+heading[0].length,headings[i+1]?.index||html.length);
    const monthAndDate=/<div[^>]*class=["'][^"']*fomc-meeting__month[^"']*["'][^>]*>([\s\S]*?)<\/div>[\s\S]*?<div[^>]*class=["'][^"']*fomc-meeting__date[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
    let ordinal=0;
    for(const row of section.matchAll(monthAndDate)){
      const monthText=clean(row[1]).split('/').at(-1).toLowerCase(),dateText=clean(row[2]);
      // A notation vote is not a scheduled rate-decision meeting.
      if(!/^\d{1,2}\s*[-–]\s*\d{1,2}\*?$/.test(dateText))continue;
      const month=months[monthText],day=Number(dateText.match(/[-–]\s*(\d{1,2})/)?.[1]);
      if(!month||!day)throw new Error('Fed月/日格式变化，保留上次快照');
      ordinal++;
      events.push(event({id:`fed-fomc-${year}-${pad(ordinal)}`,kind:'fomc',date:isoDate(year,month,day),time:'14:00',referencePeriod:`${year}-${pad(month)}`},'fed',now));
    }
    if(ordinal<7||ordinal>9)throw new Error(`Fed ${year}常规会议数量异常，保留上次快照`);
  }
  if(events.length<8)throw new Error('Fed未发现完整会议年表，保留上次快照');
  return dedupe(events);
}
export function parseTreasuryCalendar(html,now=new Date().toISOString()){
  const content=html.match(/id=["']?block-hamilton-content["']?[\s\S]*?(?=<aside|<footer|$)/i)?.[0]||html;
  const plain=clean(content);
  const blocks=[...plain.matchAll(/DOCUMENTS RELEASED at\s+(\d{1,2}):(\d{2})\s*(AM|PM)\s+\w+,?\s+(\w+)\s+(\d{1,2}),?\s+(20\d{2})([\s\S]*?)(?=DOCUMENTS RELEASED at|$)/gi)];
  const events=[];
  for(const block of blocks){
    const body=block[7];const kind=/Financing Estimates/i.test(body)?'borrowing':/Policy Statement/i.test(body)&&/TBAC/i.test(body)?'qra':null;
    if(!kind)continue;
    const month=months[block[4].toLowerCase()],day=Number(block[5]),year=Number(block[6]);
    const hour=Number(block[1])%12+(block[3].toUpperCase()==='PM'?12:0),time=`${pad(hour)}:${block[2]}`;
    const quarter=m=>Math.ceil(m/3);
    events.push(event({id:`treasury-${kind}-${year}-Q${quarter(month)}`,kind,date:isoDate(year,month,day),time,referencePeriod:`${year}-Q${quarter(month)}`},'treasury',now));
    const next=body.match(/The next release is scheduled for\s+(\w+)\s+(\d{1,2})\s*,\s*(20\d{2})/i);
    if(next){
      const nextMonth=months[next[1].toLowerCase()],nextYear=Number(next[3]);
      // The next-release paragraph states the date; it does not separately
      // promise the time. A reviewed baseline may supply its confirmed time.
      events.push(event({id:`treasury-${kind}-${nextYear}-Q${quarter(nextMonth)}`,kind,date:isoDate(nextYear,nextMonth,Number(next[2])),referencePeriod:`${nextYear}-Q${quarter(nextMonth)}`},'treasury',now));
    }
  }
  if(!events.some(e=>e.kind==='qra')||!events.some(e=>e.kind==='borrowing'))throw new Error('Treasury未发现明确借款/QRA日期，保留上次快照');
  return dedupe(events);
}
function dedupe(events){const map=new Map();for(const e of events){if(map.has(e.id)&&map.get(e.id).date!==e.date)throw new Error('来源内稳定事件ID冲突');map.set(e.id,e);}return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));}
function blank(def){return {...def,status:'never',lastSuccessAt:null,lastAttemptAt:null,count:0};}
async function readRows(env={}){
  if(env.DB){const r=await env.DB.prepare('SELECT source, payload FROM icmf_source_snapshots').all();return new Map((r.results||[]).map(row=>[row.source,JSON.parse(row.payload)]));}
  return new Map(localRows);
}
async function saveRow(env,id,row){
  if(env.DB)await env.DB.prepare('INSERT INTO icmf_source_snapshots (source, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(source) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at').bind(id,JSON.stringify(row),row.source.lastAttemptAt).run();
  else localRows.set(id,structuredClone(row));
}
export async function readCalendarSnapshot(env={}){
  const rows=await readRows(env);
  const sources=SOURCE_DEFINITIONS.map(d=>rows.get(d.id)?.source||blank(d));
  const events=dedupe([...rows.values()].flatMap(r=>r.events||[]));
  const changes=[...rows.values()].flatMap(r=>r.changes||[]).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,150);
  return {sources,events,changes,updatedAt:sources.map(s=>s.lastAttemptAt).filter(Boolean).sort().at(-1)||null,durable:!!env.DB};
}
export function diffEvents(previous,next,now){
  const oldById=new Map(previous.map(e=>[e.id,e])),changes=[];
  for(const e of next){const old=oldById.get(e.id);let kind;
    if(e.status==='cancelled'&&old?.status!=='cancelled')kind='cancelled';
    else if(old&&old.date!==e.date)kind='rescheduled';
    else if(!old&&e.date>=now.slice(0,10))kind='added';
    if(kind)changes.push({id:`${e.id}:${kind}:${old?.date||''}:${e.date}`,eventId:e.id,title:e.title,kind,oldDate:old?.date,newDate:e.date,at:now});
  }
  // Missing entries are not cancellation evidence: feeds roll out of coverage.
  return changes;
}
async function refreshSource(def,old,env,options){
  const now=options.now||new Date().toISOString(),fetcher=options.fetcher||fetch;
  try{
    const response=await fetcher(def.url,{headers:{Accept:def.id==='bls'?'text/calendar':'text/html','User-Agent':'ICMFCalendar/2.0 official public schedule reader'},signal:AbortSignal.timeout(12000),redirect:'follow'});
    if(!response.ok)throw new Error(`官方源返回 HTTP ${response.status}`);
    const length=Number(response.headers.get('content-length')||0);if(length>2_000_000)throw new Error('来源响应过大');
    const text=await response.text();if(text.length>2_000_000)throw new Error('来源响应过大');
    let current=({bls:parseBLSCalendar,fed:parseFedCalendar,treasury:parseTreasuryCalendar}[def.id])(text,now);
    const oldEvents=old?.events||[],oldById=new Map(oldEvents.map(e=>[e.id,e]));
    current=current.map(e=>({...e,previousDate:oldById.get(e.id)?.date!==e.date?oldById.get(e.id)?.date:oldById.get(e.id)?.previousDate}));
    const newIds=new Set(current.map(e=>e.id)),newKindDates=new Set(current.map(e=>`${e.kind}:${e.date}`));
    const events=dedupe([...oldEvents.filter(e=>!newIds.has(e.id)&&!(e.id.includes('-uid-')&&newKindDates.has(`${e.kind}:${e.date}`))),...current]);
    const newChanges=diffEvents(oldEvents,current,now),newChangeIds=new Set(newChanges.map(c=>c.id));
    const changes=[...newChanges,...(old?.changes||[]).filter(c=>!newChangeIds.has(c.id))].slice(0,100);
    const row={source:{...def,status:'ok',lastSuccessAt:now,lastAttemptAt:now,count:current.length,coverageStart:current[0]?.date,coverageEnd:current.at(-1)?.date},events,changes};
    await saveRow(env,def.id,row);return row;
  }catch(error){
    const row={source:{...(old?.source||blank(def)),status:'error',lastAttemptAt:now,error:String(error?.message||error).slice(0,200)},events:old?.events||[],changes:old?.changes||[]};
    await saveRow(env,def.id,row);return row;
  }
}
export async function refreshCalendar(env={},options={}){
  if(inFlight)return inFlight;
  inFlight=(async()=>{
    const now=options.now||new Date().toISOString(),stamp=Date.parse(now),rows=await readRows(env);
    await Promise.all(SOURCE_DEFINITIONS.map(async def=>{
      const old=rows.get(def.id),source=old?.source,last=Date.parse(source?.lastAttemptAt||0);
      const ttl=source?.status==='error'?ERROR_RETRY:SIX_HOURS;
      // Explicit refresh has a 30s lower bound to protect sources from repeated clicks.
      if(source?.lastAttemptAt&&stamp-last<(options.force?30000:ttl))return;
      await refreshSource(def,old,env,{...options,now});
    }));
    return readCalendarSnapshot(env);
  })();
  try{return await inFlight;}finally{inFlight=null;}
}
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function sameOrigin(request){const origin=request.headers.get('origin');if(!origin)return false;try{return new URL(origin).origin===new URL(request.url).origin;}catch{return false;}}
export async function handleCalendarRequest(request,env={},ctx={}){
  const pathname=new URL(request.url).pathname;
  if(!['/api/calendar','/api/calendar/refresh','/api/calendar/scheduled-refresh','/api/health'].includes(pathname))return null;
  try{
    if(pathname==='/api/health')return request.method==='GET'?json({ok:true,storage:env.DB?'d1':'memory',durable:!!env.DB,sources:SOURCE_DEFINITIONS.map(s=>({id:s.id,url:s.url}))}):json({error:'Method not allowed'},405);
    if(pathname==='/api/calendar'){
      if(request.method!=='GET')return json({error:'Method not allowed'},405);
      const current=await readCalendarSnapshot(env);
      const now=Date.now(),stale=current.sources.some(s=>!s.lastAttemptAt||now-Date.parse(s.lastAttemptAt)>(s.status==='error'?ERROR_RETRY:SIX_HOURS));
      if(stale)return json(await refreshCalendar(env));
      return json(current);
    }
    if(request.method!=='POST')return json({error:'Method not allowed'},405);
    if(pathname==='/api/calendar/refresh'&&!sameOrigin(request))return json({error:'仅接受本站发起的刷新'},403);
    // Sites dispatch authenticates and authorizes this owner-private Site.
    // Non-visitor service calls have no Origin; PUBLIC mode must be set by the
    // owner when changing audience so origin-less writes are rejected there.
    if(pathname==='/api/calendar/scheduled-refresh'&&!sameOrigin(request)&&(request.headers.has('origin')||env.ICMF_PUBLIC_SITE==='true'))return json({error:'后台刷新必须经私有站点服务访问边界'},403);
    return json(await refreshCalendar(env,{force:pathname==='/api/calendar/refresh'}));
  }catch(error){return json({error:'日程存储或同步暂时不可用，现有前端快照保留',detail:String(error?.message||error).slice(0,200)},503);}
}
