// Run from the ICMF checkout. This projection never alters the original evidence files.
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const input=path.resolve(root,'../market-workbench/data/analysis-history');
const output=path.join(root,'public/research/review-archives.json');
const archives=[];
for(const name of (await readdir(input,{recursive:true})).filter(name=>name.endsWith('.json')).sort()){
 const raw=await readFile(path.join(input,name),'utf8'),row=JSON.parse(raw),sourceDigest=createHash('sha256').update(raw).digest('hex');
 if(row.archiveVersion!==1||typeof row.scoringVersion!=='string'||!Array.isArray(row.snapshot?.stocks))throw Error(`Unsupported source archive: ${name}`);
 const s=row.snapshot;
 archives.push({archiveVersion:1,scoringVersion:row.scoringVersion,archiveId:sourceDigest.slice(0,20),sourceDigest,snapshot:{analysisAsOf:s.analysisAsOf,generatedAt:s.generatedAt,scoringVersion:s.scoringVersion,provider:s.provider,policy:s.policy,isIntraday:s.isIntraday,stocks:s.stocks.map(stock=>({ticker:stock.ticker,asOf:stock.asOf,price:stock.price,temperature:stock.temperature})),sectors:[]}});
}
const bundle={schemaVersion:1,exportedAt:new Date().toISOString(),sourceArchiveCount:archives.length,dates:[...new Set(archives.map(item=>item.snapshot.analysisAsOf))].sort(),archives};
await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify(bundle)+'\n');
console.log(JSON.stringify({archives:archives.length,dates:bundle.dates,bytes:Buffer.byteLength(JSON.stringify(bundle)),output}));
