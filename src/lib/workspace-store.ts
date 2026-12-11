'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { WorkspaceRepository, WORKSPACE_KEY, type WorkspaceBackup, type WorkspaceState } from './storage';
import { useCloudWorkspace } from './use-cloud-workspace';

export function useWorkspaceStore(initialStore:WorkspaceBackup){
 const initial=useRef(initialStore),repository=useRef<WorkspaceRepository|null>(null);
 const [state,setState]=useState<WorkspaceState>({store:initialStore,loaded:false,storageError:null,writeBlocked:false,recoveryRaw:null,recoveryExported:false,conflicts:[],backups:[],revision:0,trash:[],lastSavedAt:null});
 useEffect(()=>{
  let storage:Storage;
  try{storage=window.localStorage;}catch{setState(previous=>({...previous,loaded:true,writeBlocked:true,storageError:'浏览器阻止访问本地存储。请使用导出备份保留当前修改。'}));return;}
  const repo=new WorkspaceRepository(storage,initial.current);repository.current=repo;
  const unsubscribe=repo.subscribe(()=>setState(repo.getSnapshot()));repo.load();
  const incoming=(event:StorageEvent)=>{if(event.storageArea===storage&&(event.key===WORKSPACE_KEY||event.key===null))repo.acceptIncoming(event.newValue);};
  window.addEventListener('storage',incoming);
  return()=>{unsubscribe();window.removeEventListener('storage',incoming);repository.current=null;};
 },[]);
 const setStore=useCallback((action:WorkspaceBackup|((previous:WorkspaceBackup)=>WorkspaceBackup))=>{
  if(repository.current)repository.current.setStore(action);
  else setState(previous=>({...previous,store:typeof action==='function'?action(previous.store):action}));
 },[]);
 const downloadRecovery=useCallback(()=>{
  const raw=repository.current?.getSnapshot().recoveryRaw;if(raw===null||raw===undefined)return;
  const url=URL.createObjectURL(new Blob([raw],{type:'text/plain;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=`ICMF-原始存储恢复-${new Date().toISOString().slice(0,10)}.txt`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);repository.current?.markRecoveryExported();
 },[]);
 const stateRef=useRef(state);stateRef.current=state;
 const cloud=useCloudWorkspace(state,initial.current,data=>{const repo=repository.current;if(!repo)return false;repo.setStore(data);return !repo.getSnapshot().writeBlocked;},()=>repository.current?.getSnapshot().store||stateRef.current.store);
 return {...state,setStore,downloadRecovery,cloud,
  resolveConflict:(id:string,choice:'local'|'incoming')=>repository.current?.resolveConflict(id,choice),
  restoreBackup:(id:string)=>repository.current?.restoreBackup(id),
  initializeAfterExport:()=>repository.current?.initializeAfterExport(initial.current),
  checkpoint:(reason?:string)=>repository.current?.checkpoint(reason),
  retrySave:()=>repository.current?.retrySave(),
  deleteCustomEvent:(id:string)=>repository.current?.deleteCustomEvent(id),
  restoreDeletedEvent:(id:string)=>repository.current?.restoreDeletedEvent(id),
 };
}
export type WorkspaceStore=ReturnType<typeof useWorkspaceStore>;
