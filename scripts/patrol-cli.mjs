#!/usr/bin/env node
// Standalone CLI Patrol & Pre-Market Briefing Runner for Cron / Antigravity Scheduled Triggers / Cloud Run Jobs

import { readFile } from 'node:fs/promises';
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
const mode = args.has('--briefing') ? 'briefing' : 'patrol';
const refreshTemp = args.has('--refresh-temp');
const force = args.has('--force');

const root = fileURLToPath(new URL('../', import.meta.url));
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

  if (mode === 'briefing') {
    if (refreshTemp) {
      await temperatureEngine.refresh(env, { scope: 'priority' }).catch(e => console.warn('Temp sync skipped:', e.message));
    }
    const pushRes = await alertService.pushBriefing(env, { force });
    const { briefing } = await alertService.readBriefing(env);
    console.log(JSON.stringify({ mode: 'briefing', dateET: briefing?.dateET, headline: briefing?.synthesis?.headline, pushRes }, null, 2));
  } else {
    const result = await alertService.runPatrol(env, {
      force,
      refreshTemperature: refreshTemp,
      temperatureScope: 'priority',
    });
    console.log(JSON.stringify(result, null, 2));
  }
} finally {
  DB.close();
}
