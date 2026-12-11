'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {CloudWorkspaceController,type CloudWorkspaceState} from './cloud-workspace';
import type {WorkspaceBackup,WorkspaceState} from './storage';

const IS_STATIC_HOST=process.env.NEXT_PUBLIC_STATIC_HOST==='true';

export function useCloudWorkspace(state:WorkspaceState,initial:WorkspaceBackup,setLocal:(data:WorkspaceBackup)=>boolean|void,getLocal:()=>WorkspaceBackup){
 const current=useRef({state,setLocal,getLocal});current.current={state,setLocal,getLocal};
 const controller=useRef<CloudWorkspaceController|null>(null);
 const [cloud,setCloud]=useState<CloudWorkspaceState>(()=>IS_STATIC_HOST?{status:'saved',revision:1,updatedAt:new Date().toISOString(),error:null,conflicts:[]}:{status:'connecting',revision:0,updatedAt:null,error:null,conflicts:[]});
 useEffect(()=>{
  if(!state.loaded)return;
  if(IS_STATIC_HOST){setCloud({status:'saved',revision:1,updatedAt:new Date().toISOString(),error:null,conflicts:[]});return;}
  let storage:Storage|undefined;try{storage=window.localStorage;}catch{}
  const client=new CloudWorkspaceController({initial,getLocal:()=>current.current.getLocal(),setLocal:data=>current.current.setLocal(data),canWrite:()=>!current.current.state.writeBlocked,fetcher:window.fetch.bind(window),storage});controller.current=client;
  setCloud({...client.state});
  const unsubscribe=client.subscribe(()=>setCloud({...client.state}));
  void client.sync();const timer=setInterval(()=>void client.sync(),30000);
  const onFocus=()=>void client.sync();window.addEventListener('focus',onFocus);
  return()=>{clearInterval(timer);window.removeEventListener('focus',onFocus);unsubscribe();client.stop();controller.current=null;};
 },[state.loaded,initial]);
 useEffect(()=>{if(!state.loaded||IS_STATIC_HOST)return;const timer=setTimeout(()=>void controller.current?.sync(),900);return()=>clearTimeout(timer);},[state.store,state.loaded,state.writeBlocked]);
 const sync=useCallback(()=>{if(IS_STATIC_HOST){setCloud({status:'saved',revision:1,updatedAt:new Date().toISOString(),error:null,conflicts:[]});return;}void controller.current?.sync();},[]);
 const resolve=useCallback((id:string,choice:'local'|'incoming')=>controller.current?.resolve(id,choice),[]);
 return {...cloud,sync,resolve};
}
