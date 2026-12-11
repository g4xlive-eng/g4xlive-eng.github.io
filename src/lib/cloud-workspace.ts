import { isWorkspaceBackup, mergeWorkspaces, type WorkspaceBackup, type WorkspaceConflict } from './storage';

export interface CloudWorkspaceSnapshot {revision:number;data:WorkspaceBackup|null;updatedAt:string|null;durable:boolean}
export interface CloudWorkspaceState {status:'connecting'|'syncing'|'saved'|'offline'|'conflict';revision:number;updatedAt:string|null;error:string|null;conflicts:WorkspaceConflict[]}
export const CLOUD_BASE_KEY='icmf-cloud-base-v1';
export const CLOUD_PENDING_CONFLICT_KEY='icmf-cloud-pending-conflicts-v1';
interface PendingCloudConflicts {version:1;snapshot:CloudWorkspaceSnapshot;conflicts:WorkspaceConflict[]}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export function validCloudSnapshot(value:unknown):value is CloudWorkspaceSnapshot {
 const x=value as CloudWorkspaceSnapshot;
 return !!x&&Number.isInteger(x.revision)&&x.revision>=0&&x.durable===true&&(x.data===null||isWorkspaceBackup(x.data))&&(x.updatedAt===null||typeof x.updatedAt==='string');
}
function validPendingConflicts(value:unknown):value is PendingCloudConflicts {
 const x=value as PendingCloudConflicts;
 if(!x||x.version!==1||!validCloudSnapshot(x.snapshot)||!x.snapshot.data||!Array.isArray(x.conflicts)||!x.conflicts.length)return false;
 const ids=new Set<string>();
 return x.conflicts.every(conflict=>{
  if(!conflict||!['record','custom'].includes(conflict.kind)||typeof conflict.key!=='string'||conflict.id!==`${conflict.kind}:${conflict.key}`||ids.has(conflict.id)||typeof conflict.detectedAt!=='string')return false;
  ids.add(conflict.id);
  return [conflict.local,conflict.incoming].every(item=>item===null||isWorkspaceBackup({version:1,records:conflict.kind==='record'?{[conflict.key]:item}:{},custom:conflict.kind==='custom'?[item]:[],symbols:[]})&&(conflict.kind!=='custom'||(item as WorkspaceBackup['custom'][number]).id===conflict.key));
 });
}
export class CloudWorkspaceController {
 state:CloudWorkspaceState={status:'connecting',revision:0,updatedAt:null,error:null,conflicts:[]};
 private base:WorkspaceBackup;private busy=false;private stopped=false;
 private pendingSnapshot:CloudWorkspaceSnapshot|null=null;
 private listeners=new Set<()=>void>();
 constructor(private options:{initial:WorkspaceBackup;getLocal:()=>WorkspaceBackup;setLocal:(data:WorkspaceBackup)=>boolean|void;canWrite:()=>boolean;fetcher:typeof fetch;storage?:Pick<Storage,'getItem'|'setItem'>}){
  this.base=options.initial;
  try{const raw=options.storage?.getItem(CLOUD_BASE_KEY);const value=raw&&JSON.parse(raw);if(validCloudSnapshot(value)&&value.data)this.base=value.data;}catch{/* A damaged base cannot replace a valid workspace. */}
  try{
   const raw=options.storage?.getItem(CLOUD_PENDING_CONFLICT_KEY),pending=raw&&JSON.parse(raw);
   if(validPendingConflicts(pending)){
    this.pendingSnapshot=pending.snapshot;
    this.state={status:'conflict',revision:pending.snapshot.revision,updatedAt:pending.snapshot.updatedAt,error:'上次未解决的跨设备修改已恢复，请选择版本后继续同步。',conflicts:pending.conflicts};
   }
  }catch{/* The old cloud base still detects conflicts if pending metadata is damaged. */}
 }
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>{this.listeners.delete(listener);};};
 private emit(patch:Partial<CloudWorkspaceState>){this.state={...this.state,...patch};for(const listener of this.listeners)listener();}
 stop(){this.stopped=true;this.listeners.clear();}
 private remember(snapshot:CloudWorkspaceSnapshot){
  this.base=snapshot.data||this.options.initial;
  try{this.options.storage?.setItem(CLOUD_BASE_KEY,JSON.stringify(snapshot));}catch{/* Cloud is durable; local workspace already has its own recovery handling. */}
 }
 private persistPending(conflicts:WorkspaceConflict[]){
  try{this.options.storage?.setItem(CLOUD_PENDING_CONFLICT_KEY,JSON.stringify(conflicts.length&&this.pendingSnapshot?{version:1,snapshot:this.pendingSnapshot,conflicts}:null));}catch{/* Retain the older base/marker so a refresh cannot silently accept an unresolved branch. */}
 }
 sync=async()=>{
  if(this.busy||this.stopped||this.state.conflicts.length||!this.options.canWrite())return;
  this.busy=true;this.emit({status:'syncing',error:null});
  try{
   for(let attempt=0;attempt<3;attempt++){
    const response=await this.options.fetcher('/api/workspace',{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error('云端记录暂不可用，修改已保存在本浏览器。');
    const remote:unknown=await response.json();if(!validCloudSnapshot(remote))throw Error('云端记录校验失败，未覆盖本机内容。');
    if(this.stopped)return;
    const local=this.options.getLocal(),incoming=remote.data||this.options.initial;
    const merged=remote.data===null?{store:local,conflicts:[]}:mergeWorkspaces(this.base,local,incoming);
    if(merged.conflicts.length){
     try{this.options.storage?.setItem('icmf-cloud-conflict-v1',JSON.stringify({local,incoming,base:this.base,at:new Date().toISOString()}));}catch{}
     this.pendingSnapshot=remote;
     this.persistPending(merged.conflicts);
     if(!same(merged.store,local))this.options.setLocal(merged.store);
     this.emit({status:'conflict',revision:remote.revision,updatedAt:remote.updatedAt,error:'同一记录在不同设备上发生修改，已保留双方版本，请选择后继续同步。',conflicts:merged.conflicts});return;
    }
    if(!same(merged.store,local)&&this.options.setLocal(merged.store)===false)throw Error('本地恢复副本尚未保存，已暂停同步，请先处理存储提示。');
    this.remember(remote);
    if(remote.data&&same(merged.store,remote.data)){this.emit({status:'saved',revision:remote.revision,updatedAt:remote.updatedAt});return;}
    if(!this.options.canWrite())throw Error('本地记录保护已暂停写入，请先处理恢复提示。');
    const saved=await this.options.fetcher('/api/workspace',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedRevision:remote.revision,data:merged.store}),signal:AbortSignal.timeout(15000)});
    if(saved.status===409)continue;
    if(!saved.ok)throw Error('云端尚未保存，浏览器副本保留，可重试或导出。');
    const snapshot:unknown=await saved.json();if(!validCloudSnapshot(snapshot))throw Error('云端保存结果校验失败，请重试核对。');
    this.remember(snapshot);this.emit({status:'saved',revision:snapshot.revision,updatedAt:snapshot.updatedAt});return;
   }
   throw Error('云端记录持续更新中，当前副本保留，稍后重试。');
  }catch(error){if(!this.stopped)this.emit({status:'offline',error:error instanceof Error?error.message:'同步暂不可用，浏览器副本保留。'});}
  finally{this.busy=false;if(!this.stopped&&this.state.status==='saved'&&!same(this.options.getLocal(),this.base))queueMicrotask(()=>void this.sync());}
 };
 resolve=(id:string,choice:'local'|'incoming')=>{
  const conflict=this.state.conflicts.find(item=>item.id===id);if(!conflict)return;
  const store=structuredClone(this.options.getLocal());
  const value=choice==='incoming'?conflict.incoming:conflict.kind==='record'?store.records[conflict.key]??null:store.custom.find(event=>event.id===conflict.key)??null;
  if(conflict.kind==='record'){if(value)store.records[conflict.key]=value as WorkspaceBackup['records'][string];else delete store.records[conflict.key];}
  else{store.custom=store.custom.filter(event=>event.id!==conflict.key);if(value)store.custom.push(value as WorkspaceBackup['custom'][number]);}
  if(this.options.setLocal(store)===false){this.emit({error:'所选版本的本地恢复副本尚未保存，冲突仍保留。请先处理存储提示，再重新选择。'});return;}
  const conflicts=this.state.conflicts.filter(item=>item.id!==id);
  this.persistPending(conflicts);
  if(!conflicts.length&&this.pendingSnapshot){this.remember(this.pendingSnapshot);this.pendingSnapshot=null;}
  this.emit({conflicts,status:conflicts.length?'conflict':'connecting',error:conflicts.length?this.state.error:null});
  if(!conflicts.length)void this.sync();
 };
}
