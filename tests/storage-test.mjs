import assert from 'node:assert/strict';
import storage from '../.test-build/lib/storage.js';
const {WorkspaceRepository,WORKSPACE_KEY,BACKUPS_KEY,RECOVERY_KEY,readWorkspace,mergeWorkspaces}=storage;
let checks=0;
const equal=(actual,expected,message)=>{assert.deepEqual(actual,expected,message);checks++;};
const clone=value=>JSON.parse(JSON.stringify(value));
const initial=()=>({version:1,records:{},custom:[],symbols:['QQQ','SPY']});
const note=text=>({note:text,checked:[],status:'observing',starred:false});
class MemoryStorage {
 data=new Map(); writes=[];
 getItem(key){return this.data.get(key)??null;}
 setItem(key,value){this.writes.push([key,value]);this.data.set(key,value);}
}
const primary=memory=>readWorkspace(memory.getItem(WORKSPACE_KEY)).data;
const exampleEvent=()=>({id:'custom-test',title:'测试事件',date:'2026-11-04',category:'custom',impact:'medium',certainty:'user',source:{name:'手动研究',url:'',verifiedAt:'2026-11-01'},description:'测试观察',symbols:['QQQ'],stages:{before:{start:'2026-11-02',end:'2026-11-03',title:'提前',description:'提前观察',checks:[]},during:{start:'2026-11-04',end:'2026-11-04',title:'当日',description:'当日观察',checks:[]},after:{start:'2026-11-05',end:'2026-11-06',title:'事后',description:'复盘',checks:[]}}});

// A corrupt primary key survives both load and later edits, with no silent reset.
for(const raw of ['{broken json','{"version":1,"records":null,"custom":[],"symbols":[]}']){
 const memory=new MemoryStorage();memory.data.set(WORKSPACE_KEY,raw);
 const repo=new WorkspaceRepository(memory,initial());repo.load();repo.setStore(s=>({...s,records:{a:note('仍在内存')}}));
 equal(repo.getSnapshot().writeBlocked,true,'Corrupt state blocks writes');
 equal(memory.getItem(WORKSPACE_KEY),raw,'Corrupt original is never overwritten');
 equal(repo.getSnapshot().store.records.a.note,'仍在内存','Blocked edits remain exportable');
 equal(repo.getSnapshot().recoveryRaw,raw,'Raw recovery content retained');
 equal(repo.initializeAfterExport(initial()),false,'Explicit initialization requires export');
 repo.markRecoveryExported();equal(repo.initializeAfterExport(initial()),true,'Exported original can be explicitly reset');
 equal(primary(memory),initial(),'Explicit reset writes the selected initial state');
 equal(JSON.parse(memory.getItem(RECOVERY_KEY)).at(-1).raw,raw,'Reset archives exact corrupt bytes');
}

// Legacy v1 remains compatible and is not rewritten merely by opening the page.
{
 const memory=new MemoryStorage(),data=initial();data.records.a=note('旧笔记');memory.data.set(WORKSPACE_KEY,JSON.stringify(data));
 const repo=new WorkspaceRepository(memory,initial());repo.load();
 equal(repo.getSnapshot().store,data,'Legacy data loads intact');equal(memory.writes.length,0,'Load performs no writes');
 repo.setStore(s=>({...s,records:{...s.records,b:note('新笔记')}}));
 equal(primary(memory).records.a.note,'旧笔记','Editing preserves old records');
 equal(repo.getSnapshot().revision,1,'First edit attaches revision');
 equal(readWorkspace(memory.getItem(WORKSPACE_KEY)).sync.parentId.startsWith('legacy-'),true,'Revision links legacy parent');
 equal(repo.getSnapshot().backups[0].data,data,'Pre-edit original is backed up');
}

// Ordinary keystrokes are saved immediately but history does not grow per keystroke.
{
 let tick=Date.parse('2026-11-01T10:00:00Z');const memory=new MemoryStorage(),repo=new WorkspaceRepository(memory,initial(),()=>new Date(tick));repo.load();
 for(let i=0;i<10;i++)repo.setStore(s=>({...s,records:{a:note(String(i))}}));
 equal(repo.getSnapshot().backups.length,1,'One automatic backup per minute');
 equal(primary(memory).records.a.note,'9','Latest keystroke is persisted');
 for(let i=0;i<25;i++){tick+=61000;repo.setStore(s=>({...s,records:{a:note(`minute-${i}`)}}));}
 equal(repo.getSnapshot().backups.length,20,'History bounded to 20');
 equal(JSON.parse(memory.getItem(BACKUPS_KEY)).length,20,'Persisted history bounded too');
 const restore=repo.getSnapshot().backups[5];repo.restoreBackup(restore.id);
 equal(primary(memory),restore.data,'Explicit restore selects historical snapshot');
 equal(repo.getSnapshot().backups.some(b=>b.data.records.a?.note==='minute-24'),true,'Restore preserves replaced current state');
}

// Separate record edits made from the same starting version combine automatically.
{
 const memory=new MemoryStorage(),a=new WorkspaceRepository(memory,initial()),b=new WorkspaceRepository(memory,initial());a.load();b.load();
 a.setStore(s=>({...s,records:{...s.records,a:note('标签A')}}));
 b.setStore(s=>({...s,records:{...s.records,b:note('标签B')}}));
 equal(primary(memory).records,{a:note('标签A'),b:note('标签B')},'Independent tab edits merge');
 equal(b.getSnapshot().conflicts.length,0,'Independent edits have no conflict');
 a.acceptIncoming(memory.getItem(WORKSPACE_KEY));
 equal(a.getSnapshot().store,primary(memory),'Clean tab follows merged revision');
}

// Same-record divergences stop writing and keep both versions until explicit choice.
{
 const memory=new MemoryStorage(),seed=initial();seed.records.a=note('共同起点');memory.data.set(WORKSPACE_KEY,JSON.stringify(seed));
 const a=new WorkspaceRepository(memory,initial()),b=new WorkspaceRepository(memory,initial());a.load();b.load();
 a.setStore(s=>({...s,records:{a:note('版本A')}}));b.setStore(s=>({...s,records:{a:note('版本B')}}));
 equal(b.getSnapshot().writeBlocked,true,'Conflict pauses save');equal(primary(memory).records.a.note,'版本A','Incoming original stays persisted');
 const conflict=b.getSnapshot().conflicts[0];equal(conflict.local.note,'版本B','Local branch preserved');equal(conflict.incoming.note,'版本A','Other branch preserved');
 b.resolveConflict(conflict.id,'local');equal(primary(memory).records.a.note,'版本B','Explicit local resolution persisted');equal(b.getSnapshot().writeBlocked,false,'Resolution resumes saves');
 equal(b.getSnapshot().backups.some(item=>item.data.records.a?.note==='版本A'),true,'Unchosen branch remains in backups');
}

// Deleted custom events and their notes can be restored without re-entering them.
{
 const memory=new MemoryStorage(),data=initial();data.custom=[exampleEvent()];data.records['custom-test']=note('关联研究笔记');memory.data.set(WORKSPACE_KEY,JSON.stringify(data));
 const repo=new WorkspaceRepository(memory,initial());repo.load();repo.deleteCustomEvent('custom-test');
 equal(primary(memory).custom.length,0,'Custom event removed from active list');equal(primary(memory).records['custom-test'],undefined,'Associated active record removed');
 equal(repo.getSnapshot().trash[0].record.note,'关联研究笔记','Trash retains the note');
 repo.restoreDeletedEvent('custom-test');equal(primary(memory),data,'Trash restore recovers event and note');equal(repo.getSnapshot().trash.length,0,'Restored event leaves trash');
}

// Set membership merges preserve independent additions and deliberate removals.
{
 const base=initial(),a=clone(base),b=clone(base);a.symbols=['QQQ','VIX'];b.symbols=['QQQ','SPY','TLT'];
 const merged=mergeWorkspaces(base,a,b);equal(new Set(merged.store.symbols),new Set(['QQQ','VIX','TLT']),'Asset additions and removals merge');
 equal(merged.conflicts.length,0,'Set membership has no false conflict');
}

// Permission/quota failure never claims persistence and leaves an exportable in-memory copy.
{
 const memory=new MemoryStorage(),repo=new WorkspaceRepository(memory,initial());repo.load();memory.setItem=()=>{throw new Error('quota');};
 repo.setStore(s=>({...s,records:{a:note('未保存内容')}}));
 equal(repo.getSnapshot().writeBlocked,true,'Storage failure pauses writes');equal(repo.getSnapshot().store.records.a.note,'未保存内容','Unwritten content retained');
 equal(memory.getItem(WORKSPACE_KEY),null,'Failed save does not invent stored content');
 memory.setItem=MemoryStorage.prototype.setItem;
 equal(repo.retrySave(),true,'Storage writes resume after quota issue resolves');
 equal(primary(memory).records.a.note,'未保存内容','Retry persists the exact in-memory edit');
}
console.log(`Storage recovery and concurrency: ${checks} checks passed.`);
