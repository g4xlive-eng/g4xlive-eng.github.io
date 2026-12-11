import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {default as worker} from '../dist/server/index.js';
for(const name of ['temperature-snapshot','review-archives']){
 const response=await worker.fetch(new Request(`https://fixture.test/research/${name}.json`),{},{});
 assert.equal(response.status,200);
 // The bundle may be compressed internally, but a platform gateway receives plain JSON.
 assert.equal(response.headers.get('Content-Encoding'),null);
 const expected=JSON.parse(await readFile(new URL(`../public/research/${name}.json`,import.meta.url),'utf8'));
 assert.deepEqual(await response.json(),expected);
 const head=await worker.fetch(new Request(`https://fixture.test/research/${name}.json`,{method:'HEAD'}),{},{});
 assert.equal(await head.text(),'');
 assert.match(head.headers.get('Content-Type'),/application\/json/);
}
console.log('Worker research assets: both JSON payloads preserve complete data and gateway-safe content encoding.');
