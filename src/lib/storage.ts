import type { CalendarEvent } from '../types';
export type ResearchRecord = {note:string; checked:string[]; status:'observing'|'verified'|'invalidated'; starred:boolean};
export type WorkspaceBackup = {version:1;records:Record<string,ResearchRecord>;custom:CalendarEvent[];symbols:string[]};
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const texts=(x:unknown):x is string[]=>Array.isArray(x)&&x.every(v=>typeof v==='string');
const date=(x:unknown):x is string=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
export function isWorkspaceBackup(x:unknown):x is WorkspaceBackup {
 if(!object(x)||x.version!==1||!object(x.records)||!Array.isArray(x.custom)||!texts(x.symbols)||x.symbols.some(s=>!/^[A-Z0-9.^=-]{1,12}$/.test(s)))return false;
 for(const [key,r] of Object.entries(x.records)){if(['__proto__','constructor','prototype'].includes(key)||!object(r)||typeof r.note!=='string'||!texts(r.checked)||typeof r.starred!=='boolean'||!['observing','verified','invalidated'].includes(String(r.status)))return false;}
 const ids=new Set<string>();
 for(const e of x.custom){
  if(!object(e)||typeof e.id!=='string'||!e.id.startsWith('custom-')||ids.has(e.id)||typeof e.title!=='string'||!e.title.trim()||typeof e.description!=='string'||!date(e.date)||e.category!=='custom'||e.certainty!=='user'||!['high','medium','low'].includes(String(e.impact))||!texts(e.symbols)||!object(e.source)||typeof e.source.name!=='string'||!date(e.source.verifiedAt)||typeof e.source.url!=='string'||(e.source.url!==''&&!/^https:\/\//.test(e.source.url))||!object(e.stages))return false;
  if(e.time!==undefined&&(typeof e.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)))return false;
  if(e.importance!==undefined&&(!Number.isInteger(e.importance)||Number(e.importance)<1||Number(e.importance)>5))return false;
  for(const phase of ['before','during','after']){const s=e.stages[phase];if(!object(s)||!date(s.start)||!date(s.end)||s.start>s.end||typeof s.title!=='string'||typeof s.description!=='string'||!texts(s.checks))return false;}
  ids.add(e.id);
 }
 return true;
}

export const WORKSPACE_KEY = 'icmf-workspace-v1';
export const BACKUPS_KEY = 'icmf-workspace-backups-v1';
export const TRASH_KEY = 'icmf-workspace-trash-v1';
export const RECOVERY_KEY = 'icmf-workspace-recovery-v1';
export interface WorkspaceRevision { id:string; parentId:string; revision:number; writerId:string; updatedAt:string }
export interface WorkspaceConflict {
 id:string; kind:'record'|'custom'; key:string; detectedAt:string;
 local:ResearchRecord|CalendarEvent|null; incoming:ResearchRecord|CalendarEvent|null;
}
export interface BackupSnapshot { id:string; createdAt:string; reason:string; revision:number; data:WorkspaceBackup }
export interface DeletedEvent { id:string; deletedAt:string; event:CalendarEvent; record?:ResearchRecord }
export interface WorkspaceState {
 store:WorkspaceBackup; loaded:boolean; storageError:string|null; writeBlocked:boolean;
 recoveryRaw:string|null; recoveryExported:boolean; conflicts:WorkspaceConflict[];
 backups:BackupSnapshot[]; revision:number; trash:DeletedEvent[]; lastSavedAt:string|null;
}
export interface StorageLike {getItem(key:string):string|null;setItem(key:string,value:string):void}
type StoreAction=WorkspaceBackup|((previous:WorkspaceBackup)=>WorkspaceBackup);
const copy=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const clean=(data:WorkspaceBackup):WorkspaceBackup=>copy({version:1,records:data.records,custom:data.custom,symbols:data.symbols});
const uid=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
function legacyId(raw:string|null):string {let hash=2166136261;for(const c of raw||'empty'){hash=Math.imul(hash^c.charCodeAt(0),16777619);}return `legacy-${hash>>>0}`;}
export function readWorkspace(raw:string|null):{data:WorkspaceBackup;sync:WorkspaceRevision|null}|null {
 if(raw===null)return null;
 try{const value=JSON.parse(raw);if(!isWorkspaceBackup(value))return null;
  const metadata=(value as unknown as Record<string,unknown>)._sync;
  const sync=object(metadata)&&typeof metadata.id==='string'&&typeof metadata.parentId==='string'&&typeof metadata.writerId==='string'&&typeof metadata.updatedAt==='string'&&Number.isInteger(metadata.revision)&&Number(metadata.revision)>=0?metadata as unknown as WorkspaceRevision:null;
  return {data:clean(value),sync};
 }catch{return null;}
}
/** Three-way merge preserves independent edits; the local side stays visible until a conflict is resolved. */
export function mergeWorkspaces(base:WorkspaceBackup,local:WorkspaceBackup,incoming:WorkspaceBackup,detectedAt=new Date().toISOString()):{store:WorkspaceBackup;conflicts:WorkspaceConflict[]} {
 const conflicts:WorkspaceConflict[]=[];
 const mergeMap=<T extends ResearchRecord|CalendarEvent>(kind:'record'|'custom',a:Record<string,T>,b:Record<string,T>,c:Record<string,T>):Record<string,T>=>{
  const result:Record<string,T>={};
  for(const key of new Set([...Object.keys(a),...Object.keys(b),...Object.keys(c)])){
   const before=a[key]??null,l=b[key]??null,r=c[key]??null;
   const chosen=same(l,r)?l:same(l,before)?r:l;
   if(!same(l,r)&&!same(l,before)&&!same(r,before))conflicts.push({id:`${kind}:${key}`,kind,key,local:copy(l),incoming:copy(r),detectedAt});
   if(chosen!==null)result[key]=copy(chosen);
  }
  return result;
 };
 const map=(events:CalendarEvent[])=>Object.fromEntries(events.map(e=>[e.id,e]));
 const records=mergeMap('record',base.records,local.records,incoming.records);
 const custom=Object.values(mergeMap('custom',map(base.custom),map(local.custom),map(incoming.custom)));
 const symbols=[...new Set([...base.symbols,...local.symbols,...incoming.symbols])].filter(symbol=>{
  const before=base.symbols.includes(symbol),l=local.symbols.includes(symbol),r=incoming.symbols.includes(symbol);
  return l===r?l:l===before?r:l;
 });
 return {store:{version:1,records,custom,symbols},conflicts};
}

/** Small browser-storage repository. Corrupt primary data is never overwritten implicitly. */
export class WorkspaceRepository {
 private state:WorkspaceState;
 private base:WorkspaceBackup;
 private baseRaw:string|null=null;
 private token='';
 private writerId=uid();
 private ancestors=new Map<string,WorkspaceBackup>();
 private listeners=new Set<()=>void>();
 private lastAutomaticBackup=Number.NEGATIVE_INFINITY;
 private dirty=false;
 private pendingIncoming:string|null=null;
 constructor(private storage:StorageLike,initial:WorkspaceBackup,private now=()=>new Date()){
  this.base=clean(initial);this.state={store:clean(initial),loaded:false,storageError:null,writeBlocked:false,recoveryRaw:null,recoveryExported:false,conflicts:[],backups:[],revision:0,trash:[],lastSavedAt:null};
 }
 getSnapshot=()=>this.state;
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>{this.listeners.delete(listener);};};
 private emit(patch:Partial<WorkspaceState>={}){this.state={...this.state,...patch};this.listeners.forEach(fn=>fn());}
 private stamp(){return this.now().toISOString();}
 private fail(message:string,raw?:string|null){this.emit({storageError:message,writeBlocked:true,...(raw!==undefined?{recoveryRaw:raw}: {})});}
 load(){
  try{
   const raw=this.storage.getItem(WORKSPACE_KEY);this.baseRaw=raw;this.token=legacyId(raw);
   this.loadAux();
   if(raw!==null){const parsed=readWorkspace(raw);if(!parsed){this.emit({loaded:true});this.fail('本地记录未通过校验，已停止自动写入。请先下载原文或恢复历史备份。',raw);return;}
    this.base=parsed.data;this.token=parsed.sync?.id||this.token;this.emit({store:parsed.data,revision:parsed.sync?.revision||0,lastSavedAt:parsed.sync?.updatedAt||null});
   }
   this.ancestors.set(this.token,clean(this.base));this.emit({loaded:true});
  }catch{this.emit({loaded:true});this.fail('浏览器存储不可访问。修改保留在当前页面，请导出备份。');}
 }
 private loadAux(){
  try{const value=JSON.parse(this.storage.getItem(BACKUPS_KEY)||'[]');if(Array.isArray(value))this.state.backups=value.filter(v=>object(v)&&typeof v.id==='string'&&typeof v.createdAt==='string'&&typeof v.reason==='string'&&Number.isInteger(v.revision)&&isWorkspaceBackup(v.data)).slice(-20) as BackupSnapshot[];}catch{/* Keep unreadable auxiliary data unchanged until an explicit action. */}
  try{const value=JSON.parse(this.storage.getItem(TRASH_KEY)||'[]');if(Array.isArray(value))this.state.trash=value.filter(v=>object(v)&&typeof v.id==='string'&&typeof v.deletedAt==='string'&&isWorkspaceBackup({version:1,records:v.record?{[String(v.id)]:v.record}:{},custom:[v.event],symbols:[]})).slice(-20) as DeletedEvent[];}catch{/* Primary data remains independent. */}
 }
 checkpoint=(reason='手动检查点',force=true)=>{
  if(!this.state.loaded)return false;
  const time=this.now().getTime();
  if(!force&&time-this.lastAutomaticBackup<60_000)return true;
  const data=clean(force?this.state.store:this.base);
  if(this.state.backups.length&&same(this.state.backups[this.state.backups.length-1].data,data)&&!force)return true;
  const snapshot:BackupSnapshot={id:uid(),createdAt:this.stamp(),reason,revision:this.state.revision,data};
  const backups=[...this.state.backups,snapshot].slice(-20);
  try{this.storage.setItem(BACKUPS_KEY,JSON.stringify(backups));this.lastAutomaticBackup=time;this.emit({backups});return true;}catch{this.fail('自动备份未能写入，已暂停保存；当前修改仍在页面内，请导出备份。');return false;}
 };
 private archiveCandidate(data:WorkspaceBackup,reason:string){
  const backups=[...this.state.backups,{id:uid(),createdAt:this.stamp(),reason,revision:this.state.revision,data:clean(data)}].slice(-20);
  this.storage.setItem(BACKUPS_KEY,JSON.stringify(backups));this.emit({backups});
 }
 setStore=(action:StoreAction)=>{
  const next=typeof action==='function'?action(this.state.store):action;
  if(!isWorkspaceBackup(next)){this.fail('修改未通过数据结构校验，当前有效记录已保留。');return;}
  if(same(next,this.state.store))return;
  this.dirty=true;this.emit({store:clean(next)});this.save();
 };
 private incorporate(raw:string|null){
  if(raw===this.baseRaw)return true;
  if(raw===null){this.fail('另一个标签页清除了本地工作区。当前内容仍在内存，请先导出备份，再选择恢复。');return false;}
  const remote=readWorkspace(raw);if(!remote){this.fail('检测到另一个标签页写入了异常内容，已暂停保存并保留双方内容。',raw);return false;}
  const remoteToken=remote.sync?.id||legacyId(raw);
  if(this.ancestors.has(remoteToken)&&remoteToken!==this.token){
   // Delayed storage events must never roll the page back to an ancestor.
   return true;
  }
  const branchBase=remote.sync?.parentId&&this.ancestors.get(remote.sync.parentId);
  const ancestor=branchBase||this.base;
  const result=mergeWorkspaces(ancestor,this.state.store,remote.data,this.stamp());
  this.ancestors.set(this.token,clean(this.base));this.ancestors.set(remoteToken,clean(remote.data));
  this.base=clean(remote.data);this.baseRaw=raw;this.token=remoteToken;
  this.emit({store:result.store,revision:Math.max(this.state.revision,remote.sync?.revision||0),lastSavedAt:remote.sync?.updatedAt||this.state.lastSavedAt});
  if(result.conflicts.length){
   try{this.archiveCandidate(this.state.store,'标签页冲突 · 当前版本');this.archiveCandidate(remote.data,'标签页冲突 · 另一版本');}catch{this.fail('冲突副本未写入，当前双方内容仍保留在页面，请分别导出。');}
   this.emit({conflicts:result.conflicts,writeBlocked:true,storageError:'检测到同一记录的并发修改，已保留双方版本。选择保留版本后继续保存。'});return false;
  }
  this.dirty=!same(this.state.store,remote.data);return true;
 }
 private save(){
  if(!this.state.loaded||this.state.writeBlocked||this.state.conflicts.length||!this.dirty)return;
  try{
   const raw=this.storage.getItem(WORKSPACE_KEY);
   if(!this.incorporate(raw))return;
   if(!this.dirty)return;
   if(!this.checkpoint('自动历史',false))return;
   const sync:WorkspaceRevision={id:uid(),parentId:this.token,revision:this.state.revision+1,writerId:this.writerId,updatedAt:this.stamp()};
   const data=clean(this.state.store),serialized=JSON.stringify({...data,_sync:sync});
   this.storage.setItem(WORKSPACE_KEY,serialized);
   this.ancestors.set(this.token,clean(this.base));this.ancestors.set(sync.id,data);
   while(this.ancestors.size>30)this.ancestors.delete(this.ancestors.keys().next().value!);
   this.base=data;this.baseRaw=serialized;this.token=sync.id;this.dirty=false;
   this.emit({revision:sync.revision,lastSavedAt:sync.updatedAt,storageError:null,writeBlocked:false});
  }catch{this.fail('浏览器未能保存修改。当前内容仍在页面内，请导出备份后检查可用存储。');}
 }
 acceptIncoming=(raw:string|null)=>{
  if(!this.state.loaded)return;
  if(this.state.writeBlocked){this.pendingIncoming=raw;return;}
  try{if(this.incorporate(raw)&&this.dirty)this.save();else this.emit();}catch{this.fail('合并另一标签页的内容时出现错误，已暂停写入以保护现有记录。');}
 };
 retrySave=()=>{
  if(this.state.recoveryRaw!==null||this.state.conflicts.length)return false;
  this.dirty=true;this.emit({writeBlocked:false,storageError:null});this.save();return !this.state.writeBlocked;
 };
 resolveConflict=(id:string,choice:'local'|'incoming')=>{
  const conflict=this.state.conflicts.find(item=>item.id===id);if(!conflict)return;
  const store=clean(this.state.store),value=choice==='local'?conflict.local:conflict.incoming;
  if(conflict.kind==='record'){if(value)store.records[conflict.key]=copy(value as ResearchRecord);else delete store.records[conflict.key];}
  else{store.custom=store.custom.filter(e=>e.id!==conflict.key);if(value)store.custom.push(copy(value as CalendarEvent));}
  const conflicts=this.state.conflicts.filter(item=>item.id!==id);
  this.dirty=true;this.emit({store,conflicts,writeBlocked:conflicts.length>0,storageError:conflicts.length?'还有待处理的标签页冲突。':null});
  if(!conflicts.length){const pending=this.pendingIncoming;this.pendingIncoming=null;if(pending!==null&&!this.incorporate(pending))return;this.save();}
 };
 markRecoveryExported=()=>this.emit({recoveryExported:true});
 private preserveRecovery(){
  if(this.state.recoveryRaw===null)return;
  const old=this.storage.getItem(RECOVERY_KEY);let archive:unknown[]=[];
  if(old){try{const parsed=JSON.parse(old);if(Array.isArray(parsed))archive=parsed;}catch{archive=[{raw:old,createdAt:this.stamp()}];}}
  this.storage.setItem(RECOVERY_KEY,JSON.stringify([...archive,{raw:this.state.recoveryRaw,createdAt:this.stamp()}].slice(-5)));
 }
 private replaceExplicitly(data:WorkspaceBackup,reason:string){
  try{
   this.preserveRecovery();this.archiveCandidate(this.state.store,reason);
   const currentRaw=this.storage.getItem(WORKSPACE_KEY),current=readWorkspace(currentRaw);
   if(current)this.archiveCandidate(current.data,'恢复前的存储版本');
   this.base=clean(current?.data||this.base);this.baseRaw=currentRaw;this.token=current?.sync?.id||legacyId(currentRaw);this.pendingIncoming=null;
   this.dirty=true;this.emit({store:clean(data),recoveryRaw:null,recoveryExported:false,conflicts:[],writeBlocked:false,storageError:null});this.save();
  }catch{this.fail('恢复前的保护副本未能保存，因此尚未覆盖原始记录。');}
 }
 initializeAfterExport=(initial:WorkspaceBackup)=>{
  if(!this.state.recoveryExported||!isWorkspaceBackup(initial))return false;
  this.replaceExplicitly(initial,'显式初始化前的页面内容');return !this.state.writeBlocked;
 };
 restoreBackup=(id:string)=>{const snapshot=this.state.backups.find(item=>item.id===id);if(!snapshot)return;this.replaceExplicitly(snapshot.data,'恢复备份前的页面内容');};
 deleteCustomEvent=(id:string)=>{
  const event=this.state.store.custom.find(item=>item.id===id);if(!event)return;
  try{
   if(!this.checkpoint('删除自定义事件前'))return;
   const trash=[...this.state.trash.filter(item=>item.id!==id),{id,deletedAt:this.stamp(),event:copy(event),...(this.state.store.records[id]?{record:copy(this.state.store.records[id])}:{})}].slice(-20);
   this.storage.setItem(TRASH_KEY,JSON.stringify(trash));this.emit({trash});
   this.setStore(previous=>{const records={...previous.records};delete records[id];return {...previous,records,custom:previous.custom.filter(item=>item.id!==id)};});
  }catch{this.fail('回收站未能写入，尚未删除事件。');}
 };
 restoreDeletedEvent=(id:string)=>{
  const item=this.state.trash.find(entry=>entry.id===id);if(!item)return;
  if(this.state.store.custom.some(e=>e.id===id)){this.emit({storageError:'当前已存在同一事件，回收站副本仍保留。'});return;}
  if(!this.checkpoint('恢复回收站事件前'))return;
  this.setStore(previous=>({...previous,custom:[...previous.custom,copy(item.event)],records:{...previous.records,...(item.record&&!previous.records[id]?{[id]:copy(item.record)}:{})}}));
  if(this.state.writeBlocked)return;
  try{const trash=this.state.trash.filter(entry=>entry.id!==id);this.storage.setItem(TRASH_KEY,JSON.stringify(trash));this.emit({trash});}catch{this.emit({storageError:'事件已恢复，回收站清理尚未保存。'});}
 };
}
