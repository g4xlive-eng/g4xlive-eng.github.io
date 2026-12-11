// Sites authenticates this private Site's MCP caller before forwarding here.
const mcpTools=[
 {name:'icmf_calendar_status',description:'读取ICMF官方日程同步状态、覆盖范围和近期变化；不访问个人笔记或持仓。',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true}},
 {name:'icmf_refresh_official_calendar',description:'刷新BLS、美联储和财政部官方日程，独立保留失败源的成功快照并写回站点数据库；不发布版本、不修改个人记录。',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true}},
 {name:'icmf_catalyst_status',description:'读取近期美国听证、SEC异常披露、跟踪法案及规则的扫描状态与重点变更。',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true}},
 {name:'icmf_refresh_catalysts',description:'扫描官方事件来源并保存公共事件至站点D1。来源分别记录成功与失败。',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true}},
];
function mcpSummary(snapshot){return{durable:snapshot.durable,updatedAt:snapshot.updatedAt,eventCount:snapshot.events.length,sources:snapshot.sources,changes:snapshot.changes.slice(0,20)};}
function catalystSummary(snapshot) {
 const now = new Date();
 const windowStart = new Date(now.getTime()-14*86400_000).toISOString().slice(0,10);
 const windowEnd = new Date(now.getTime()+14*86400_000).toISOString().slice(0,10);
 return {...mcpSummary(snapshot), changes:snapshot.changes.filter(change=>change.stars>=4).slice(0,20),
  events:snapshot.events.filter(event=>event.stars>=4 && event.date>=windowStart && event.date<=windowEnd).slice(0,20)
   .map(({id,title,date,time,kind,state,status,stars,tickers,sources})=>({id,title,date,time,kind,state,status,stars,tickers,source:sources[0]}))};
}
export async function handleMcpRequest(request,env,handlers){
 if(new URL(request.url).pathname!=='/mcp')return null;
 if(request.method!=='POST')return new Response('Method not allowed',{status:405});
 let payload;try{payload=await request.json();}catch{return new Response('Invalid JSON',{status:400});}
 const response=result=>new Response(JSON.stringify({jsonrpc:'2.0',id:payload.id??null,result}),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 if(payload.method==='server/discover')return response({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
 if(payload.method==='initialize')return response({protocolVersion:'2026-07-28',capabilities:{tools:{}},serverInfo:{name:'ICMF official calendar',version:'2.0.0'}});
 if(payload.method==='notifications/initialized')return new Response(null,{status:202});
 if(payload.method==='tools/list')return response({tools:mcpTools});
 if(payload.method==='tools/call'){
  const name=payload.params?.name;
  if(!mcpTools.some(tool=>tool.name===name))return response({content:[{type:'text',text:'Unknown calendar tool'}],isError:true});
  try{
   let data;
   if(name==='icmf_catalyst_status'||name==='icmf_refresh_catalysts'){
    const snapshot=await(name==='icmf_catalyst_status'?handlers.catalysts.read(env):handlers.catalysts.refresh(env));
    data=catalystSummary(snapshot);
   }else{
    const reading=name==='icmf_calendar_status';
    const [calendar,catalysts]=await Promise.allSettled([
     reading?handlers.read(env):handlers.refresh(env),
     reading?handlers.catalysts.read(env):handlers.catalysts.refresh(env),
    ]);
    if(calendar.status==='rejected'&&catalysts.status==='rejected')throw calendar.reason;
    data={...(calendar.status==='fulfilled'?mcpSummary(calendar.value):{calendarError:'官方日程读取或刷新失败'}),
     catalysts:catalysts.status==='fulfilled'?catalystSummary(catalysts.value):{error:'事件扫描读取或刷新失败'}};
   }
   return response({content:[{type:'text',text:JSON.stringify(data)}]});
  }
  catch(error){return response({content:[{type:'text',text:String(error?.message||error).slice(0,300)}],isError:true});}
 }
 return new Response(JSON.stringify({jsonrpc:'2.0',id:payload.id??null,error:{code:-32601,message:'Method not found'}}),{headers:{'Content-Type':'application/json'},status:200});
}
