// This site remains owner-private. The Sites gateway authenticates its visitor.
// Personal records are deliberately excluded from the calendar MCP tools.
const workspaceJson=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const workspaceOrigin=request=>{try{return new URL(request.headers.get('origin')).origin===new URL(request.url).origin;}catch{return false;}};
async function workspaceRead(env,workspaceId){
 const row=await env.DB.prepare('SELECT revision, payload, updated_at FROM icmf_research_workspace WHERE workspace_id = ?').bind(workspaceId).first();
 return row?{revision:row.revision,data:JSON.parse(row.payload),updatedAt:row.updated_at,durable:true}:{revision:0,data:null,updatedAt:null,durable:true};
}
function resolveWorkspaceIdentity(request,env){
 const googleId=request.headers.get('x-goog-authenticated-user-id')||request.headers.get('x-goog-authenticated-user-email');
 if(googleId)return googleId.replace(/^accounts\.google\.com:/,'');
 const legacyId=request.headers.get('oai-authenticated-user-id');
 if(legacyId)return legacyId;
 if(env.ICMF_PUBLIC_SITE!=='true'&&env.ICMF_DEFAULT_WORKSPACE_ID)return env.ICMF_DEFAULT_WORKSPACE_ID;
 return null;
}
export async function handleWorkspaceRequest(request,env={},validate){
 const path=new URL(request.url).pathname;
 if(path!=='/api/workspace'&&path!=='/api/workspace/history')return null;
 if(env.ICMF_ACCESS_TOKEN){
  const auth=request.headers.get('authorization')||'';
  const token=auth.startsWith('Bearer ')?auth.slice(7).trim():request.headers.get('x-icmf-token');
  if(token!==env.ICMF_ACCESS_TOKEN)return workspaceJson({error:'访问令牌无效，请核验 ICMF_ACCESS_TOKEN。'},401);
 }
 const workspaceId=resolveWorkspaceIdentity(request,env);
 if(!workspaceId)return workspaceJson({error:'请使用已授权的 Google 身份（Cloud IAP）或私有工作台所有者身份访问个人研究记录。'},401);
 if(env.ICMF_PUBLIC_SITE==='true')return workspaceJson({error:'个人研究记录仅在原拥有者私有站点范围内提供。'},403);
 if(!env.DB)return workspaceJson({error:'云端记录库尚不可用，浏览器副本已保留。',durable:false},503);
 try{
  if(path==='/api/workspace/history'){
   if(request.method!=='GET')return workspaceJson({error:'Method not allowed'},405);
   const result=await env.DB.prepare('SELECT revision, payload, updated_at FROM icmf_research_history WHERE workspace_id = ? ORDER BY revision DESC LIMIT 20').bind(workspaceId).all();
   return workspaceJson({history:(result.results||[]).map(r=>({revision:r.revision,data:JSON.parse(r.payload),updatedAt:r.updated_at}))});
  }
  if(request.method==='GET')return workspaceJson(await workspaceRead(env,workspaceId));
  if(request.method!=='PUT')return workspaceJson({error:'Method not allowed'},405);
  if(!workspaceOrigin(request))return workspaceJson({error:'仅接受本站发起的记录保存。'},403);
  if(Number(request.headers.get('content-length'))>1_000_000)return workspaceJson({error:'记录过大，请先导出备份。'},413);
  const text=await request.text();if(text.length>1_000_000)return workspaceJson({error:'记录过大，请先导出备份。'},413);
  let input;try{input=JSON.parse(text);}catch{return workspaceJson({error:'记录格式无效。'},400);}
  if(!input||typeof input!=='object'||!Number.isInteger(input.expectedRevision)||input.expectedRevision<0||!validate(input.data))return workspaceJson({error:'记录结构无效，云端原记录未修改。'},400);
  const data={version:1,records:input.data.records,custom:input.data.custom,symbols:input.data.symbols};
  const payload=JSON.stringify(data),updatedAt=new Date().toISOString(),expected=input.expectedRevision;
  let changes=0;
  if(expected===0){
   const result=await env.DB.prepare('INSERT OR IGNORE INTO icmf_research_workspace (workspace_id, revision, payload, updated_at) VALUES (?, 1, ?, ?)').bind(workspaceId,payload,updatedAt).run();
   changes=result.meta?.changes||0;
  }else{
   const result=await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO icmf_research_history (workspace_id, revision, payload, updated_at) SELECT workspace_id, revision, payload, updated_at FROM icmf_research_workspace WHERE workspace_id = ? AND revision = ?').bind(workspaceId,expected),
    env.DB.prepare('UPDATE icmf_research_workspace SET revision = revision + 1, payload = ?, updated_at = ? WHERE workspace_id = ? AND revision = ?').bind(payload,updatedAt,workspaceId,expected),
   ]);
   changes=result[1]?.meta?.changes||0;
  }
  if(!changes)return workspaceJson({error:'另一设备已有新修订，请合并后再保存。',...await workspaceRead(env,workspaceId)},409);
  return workspaceJson({revision:expected+1,data,updatedAt,durable:true});
 }catch{return workspaceJson({error:'云端记录暂未保存，浏览器副本保留，可重试或导出。'},503);}
}
