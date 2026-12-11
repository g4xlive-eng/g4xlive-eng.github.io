import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import ts from 'typescript';
const root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml','.ico':'image/x-icon','.png':'image/png','.woff2':'font/woff2'};
const assets={};
async function collect(directory){for(const entry of await readdir(directory,{withFileTypes:true})){const full=path.join(directory,entry.name);if(entry.isDirectory())await collect(full);else{const key='/'+path.relative(path.join(root,'out'),full).split(path.sep).join('/');const raw=await readFile(full),gzip=path.extname(full)==='.json'&&raw.length>1024;assets[key]={body:(gzip?gzipSync(raw):raw).toString('base64'),type:types[path.extname(full)]||'application/octet-stream',...(gzip?{encoding:'gzip'}:{})};}}}
await collect(path.join(root,'out'));
let sync=await readFile(path.join(root,'server/sync.mjs'),'utf8');
if(/^import\s/m.test(sync))throw Error('Sync worker module must be dependency-free for bundling.');
sync=sync.replace(/^export\s+(?=(?:async\s+)?function|const|class|let)/gm,'');
let mcp=await readFile(path.join(root,'server/mcp.mjs'),'utf8');mcp=mcp.replace(/^export\s+(?=(?:async\s+)?function|const|class|let)/gm,'');
let workspace=await readFile(path.join(root,'server/workspace.mjs'),'utf8');workspace=workspace.replace(/^export\s+(?=(?:async\s+)?function|const|class|let)/gm,'');
async function catalystModule(filename, names) {
  const code = await readFile(path.join(root,'server',filename),'utf8');
  if (/^import\s/m.test(code)) throw new Error(`${filename} must be dependency-free for bundling.`);
  const compiled = ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  return `const { ${names.join(', ')} } = (() => { const exports = {}; ${compiled}\nreturn exports; })();`;
}
const feedCode = await catalystModule('catalyst-feeds.mjs',['CATALYST_FEED_DEFINITIONS','scanCatalystSource']);
const scannerCode = await catalystModule('catalyst-scan.mjs',['createCatalystScanner']);
const baseline = JSON.parse(await readFile(path.join(root,'public/research/catalyst-baseline.json'),'utf8'));
const validator=ts.transpileModule(await readFile(path.join(root,'src/lib/storage.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const instructions=await readFile(path.join(root,'server/update-instructions.json'),'utf8');
const source=`${sync}\n${mcp}\n${workspace}\n${feedCode}\n${scannerCode}\nconst catalysts = createCatalystScanner(CATALYST_FEED_DEFINITIONS, scanCatalystSource, ${JSON.stringify(baseline)});\nconst workspaceValidator=(()=>{const exports={};${validator};return exports.isWorkspaceBackup;})();\nconst ICMF_ASSETS=${JSON.stringify(assets)};
export default { async fetch(request,env,ctx){
 const workspaceResult=await handleWorkspaceRequest(request,env,workspaceValidator);if(workspaceResult)return workspaceResult;
 const mcpResult=await handleMcpRequest(request,env,{read:readCalendarSnapshot,refresh:refreshCalendar,catalysts});if(mcpResult)return mcpResult;
 const catalystResult=await catalysts.handle(request,env);if(catalystResult)return catalystResult;
 const response=await handleCalendarRequest(request,env,ctx);if(response)return response;
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
 const pathname=new URL(request.url).pathname;
 if(pathname==='/api/update-instructions')return new Response(${JSON.stringify(instructions)},{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 const asset=ICMF_ASSETS[pathname==='/'?'/index.html':pathname]||ICMF_ASSETS[pathname+'.html'];
 if(!asset)return new Response('Not found',{status:404});
 const headers={'Content-Type':asset.type,'X-Content-Type-Options':'nosniff','Cache-Control':pathname.startsWith('/_next/static/')?'private, max-age=31536000, immutable':'private, no-cache'};
 const bytes=Uint8Array.from(atob(asset.body),c=>c.charCodeAt(0));
 // Compression is an internal bundle format. Send plain content to the Sites
 // gateway, which owns HTTP content encoding; avoid nested gzip at that boundary.
 const body=asset.encoding?new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')):bytes;
 return new Response(request.method==='HEAD'?null:body,{headers});
} };\n`;
await mkdir(path.join(root,'dist/server'),{recursive:true});
await writeFile(path.join(root,'dist/server/index.js'),source);
console.log(`Worker built with ${Object.keys(assets).length} assets (${Math.round(source.length/1024)} KB).`);
