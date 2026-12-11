import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import ts from 'typescript';
import { openDefaultDatabase } from './server/sqlite-db.mjs';
import { handleCalendarRequest, readCalendarSnapshot, refreshCalendar } from './server/sync.mjs';
import { handleWorkspaceRequest } from './server/workspace.mjs';
import { CATALYST_FEED_DEFINITIONS, scanCatalystSource } from './server/catalyst-feeds.mjs';
import { createCatalystScanner } from './server/catalyst-scan.mjs';
import { createLiveTemperatureEngine } from './server/temperature-live.mjs';
import { createMacroFredService } from './server/macro-fred.mjs';
import { createAlertAndBriefingService } from './server/alert-dispatcher.mjs';

const projectRoot = fileURLToPath(new URL('./', import.meta.url));
const staticRoot = path.resolve(projectRoot, 'out');

// Compile workspace backup validator once from TypeScript source
const storageTs = await readFile(path.join(projectRoot, 'src/lib/storage.ts'), 'utf8');
const compiledValidator = ts.transpileModule(storageTs, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const isWorkspaceBackup = (() => {
  const exports = {};
  new Function('exports', compiledValidator)(exports);
  return exports.isWorkspaceBackup;
})();

const DB = openDefaultDatabase();
const env = {
  ...process.env,
  DB,
  ICMF_DEFAULT_WORKSPACE_ID: process.env.ICMF_DEFAULT_WORKSPACE_ID || 'google-owner',
};

const catalystBaseline = JSON.parse(
  await readFile(path.join(projectRoot, 'public/research/catalyst-baseline.json'), 'utf8')
);
const catalysts = createCatalystScanner(CATALYST_FEED_DEFINITIONS, scanCatalystSource, catalystBaseline);
const temperatureEngine = createLiveTemperatureEngine({
  baselinePath: path.join(projectRoot, 'public/research/temperature-snapshot.json'),
});
const macroService = createMacroFredService();
const alertService = createAlertAndBriefingService({
  calendarSync: { read: readCalendarSnapshot, refresh: refreshCalendar },
  catalystScanner: catalysts,
  temperatureEngine,
  macroService,
});

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function readBodyBuffer(req, maxBytes = 1_500_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(chunks.length ? Buffer.concat(chunks) : undefined));
    req.on('error', reject);
  });
}

const port = Number(process.env.PORT || 3017);
const host = process.env.HOST || '0.0.0.0';

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || `127.0.0.1:${port}`}`);

    if (url.pathname === '/api/update-instructions') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(await readFile(path.join(projectRoot, 'server/update-instructions.json')));
      return;
    }

    if (url.pathname.startsWith('/api/')) {
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value) headers.set(key, Array.isArray(value) ? value.join(',') : value);
      }
      const hasBody = !['GET', 'HEAD'].includes(req.method || 'GET');
      const bodyBuffer = hasBody ? await readBodyBuffer(req) : undefined;
      const request = new Request(url, {
        method: req.method,
        headers,
        ...(bodyBuffer ? { body: bodyBuffer } : {}),
      });

      const ctx = {
        waitUntil: promise => promise.catch(error => console.error('Background refresh:', error.message)),
      };

      const apiResponse =
        (await handleWorkspaceRequest(request, env, isWorkspaceBackup)) ||
        (await alertService.handle(request, env)) ||
        (await temperatureEngine.handle(request, env)) ||
        (await macroService.handle(request, env)) ||
        (await catalysts.handle(request, env)) ||
        (await handleCalendarRequest(request, env, ctx));

      if (apiResponse) {
        res.writeHead(apiResponse.status, Object.fromEntries(apiResponse.headers));
        res.end(Buffer.from(await apiResponse.arrayBuffer()));
        return;
      }
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'API route not found' }));
      return;
    }

    const requestPath = decodeURIComponent(url.pathname);
    let target = path.resolve(staticRoot, '.' + requestPath);
    if (target !== staticRoot && !target.startsWith(staticRoot + path.sep)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    try {
      if ((await stat(target)).isDirectory()) target = path.join(target, 'index.html');
    } catch {
      if (!path.extname(target)) target += '.html';
    }
    const body = await readFile(target);
    res.writeHead(200, {
      'Content-Type': mime[path.extname(target)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': requestPath.startsWith('/_next/static/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (err) {
    if (err instanceof Error && err.message === 'Payload too large') {
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '请求体过大' }));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
});

server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${port} is in use. Open http://127.0.0.1:${port}, or set PORT to another value.`);
  } else {
    console.error(error.message);
  }
  process.exitCode = 1;
});

server.listen(port, host, () => {
  console.log(`ICMF Google Workbench v4.0 listening on http://${host}:${port} (SQLite durable storage active)`);
});
