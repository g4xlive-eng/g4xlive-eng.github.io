#!/usr/bin/env node
// Exports live synced snapshots into public/api-static/*.json and public/research/temperature-snapshot.json
// Used both for initial GitHub Pages deployment and automated GitHub Actions 15-min US market patrol!

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDefaultDatabase } from '../server/sqlite-db.mjs';
import { readCalendarSnapshot, refreshCalendar } from '../server/sync.mjs';
import { CATALYST_FEED_DEFINITIONS, scanCatalystSource } from '../server/catalyst-feeds.mjs';
import { createCatalystScanner } from '../server/catalyst-scan.mjs';
import { createLiveTemperatureEngine } from '../server/temperature-live.mjs';
import { createMacroFredService } from '../server/macro-fred.mjs';
import { createAlertAndBriefingService } from '../server/alert-dispatcher.mjs';

const args = new Set(process.argv.slice(2));
const skipLiveTemp = args.has('--skip-temp');
const pushBriefingNow = args.has('--push-briefing');

const root = fileURLToPath(new URL('../', import.meta.url));
const outStaticDir = path.join(root, 'public', 'api-static');
await mkdir(outStaticDir, { recursive: true });
await writeFile(path.join(root, 'public', '.nojekyll'), '', 'utf8');

const DB = openDefaultDatabase();
const env = { ...process.env, DB };

try {
  const baseline = JSON.parse(await readFile(path.join(root, 'public/research/catalyst-baseline.json'), 'utf8'));
  const catalysts = createCatalystScanner(CATALYST_FEED_DEFINITIONS, scanCatalystSource, baseline);
  const temperatureEngine = createLiveTemperatureEngine({
    baselinePath: path.join(root, 'public/research/temperature-snapshot.json'),
  });
  const macroService = createMacroFredService();
  const alertService = createAlertAndBriefingService({
    calendarSync: { read: readCalendarSnapshot, refresh: refreshCalendar },
    catalystScanner: catalysts,
    temperatureEngine,
    macroService,
  });

  if (!skipLiveTemp) {
    console.log('Syncing all US stocks regular-session temperatures (incl. ANT, SPCX, TSLA & .VIX)...');
    await temperatureEngine.refresh(env, { scope: 'all' }).catch(err => {
      console.warn('Temperature refresh warning (retaining existing snapshot):', err.message);
    });
  }

  const forceScan = args.has('--force');
  console.log(`Running official schedules, SEC/Congress/BIS/FAA/NHTSA catalysts, Form 4 Code-P insider buys, FRED macro & alert patrol (force=${forceScan})...`);
  const patrolReport = await alertService.runPatrol(env, {
    force: forceScan,
    refreshTemperature: false,
  });

  // Always regenerate today's Pre-Market Briefing so static export reflects the latest focusWatchlist & insiderBuys
  await alertService.generateBriefing(env);

  if (pushBriefingNow) {
    console.log('Pushing daily Pre-Market Briefing to configured channels...');
    await alertService.pushBriefing(env, { force: false });
  }

  const [calSnap, catSnap, macroSnap, tempSnap, briefData, alertCfg] = await Promise.all([
    readCalendarSnapshot(env),
    catalysts.read(env),
    macroService.read(env),
    temperatureEngine.readSnapshot(env),
    alertService.readBriefing(env),
    alertService.readPublicConfig(env),
  ]);

  await Promise.all([
    writeFile(path.join(outStaticDir, 'calendar.json'), JSON.stringify(calSnap), 'utf8'),
    writeFile(path.join(outStaticDir, 'catalysts.json'), JSON.stringify(catSnap), 'utf8'),
    writeFile(path.join(outStaticDir, 'macro.json'), JSON.stringify(macroSnap), 'utf8'),
    writeFile(path.join(outStaticDir, 'briefing.json'), JSON.stringify(briefData), 'utf8'),
    writeFile(path.join(outStaticDir, 'alerts-config.json'), JSON.stringify({ ...alertCfg, staticHost: true, lastPatrol: patrolReport }), 'utf8'),
    writeFile(path.join(root, 'public/research/temperature-snapshot.json'), JSON.stringify(tempSnap), 'utf8'),
  ]);

  console.log(
    `Exported static API snapshots: calendar(${calSnap.events.length}), catalysts(${catSnap.events.length}), macro(${macroSnap.items.length}), temperature(asOf=${tempSnap.analysisAsOf}, stocks=${tempSnap.stocks.length}), briefing(${briefData.briefing?.dateET}).`
  );
} finally {
  DB.close();
}
