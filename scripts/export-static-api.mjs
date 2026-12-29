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
import { createLiveTemperatureEngine, nyParts, shiftDate } from '../server/temperature-live.mjs';
import { createMacroFredService } from '../server/macro-fred.mjs';
import { createAlertAndBriefingService } from '../server/alert-dispatcher.mjs';

const args = new Set(process.argv.slice(2));
const skipLiveTemp = args.has('--skip-temp');
const pushBriefingNow = args.has('--push-briefing');

const root = fileURLToPath(new URL('../', import.meta.url));
const outStaticDir = path.join(root, 'public', 'api-static');
await mkdir(outStaticDir, { recursive: true });
await writeFile(path.join(root, 'public', '.nojekyll'), '', 'utf8');

async function readJsonSafe(filePath) {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch {
    return null;
  }
}

const prevCalSnap = await readJsonSafe(path.join(outStaticDir, 'calendar.json'));
const prevCatSnap = await readJsonSafe(path.join(outStaticDir, 'catalysts.json'));
const prevReviewBundle = await readJsonSafe(path.join(root, 'public/research/review-archives.json'));

const DB = openDefaultDatabase();
const env = { ...process.env, DB };

function reconcileCatalystsWithPrevious(catSnap, prevSnap, nowIso, minRecentDate, todayET) {
  const normalizedEvents = catSnap.events.map(ev => {
    if (ev.state === 'scheduled' && ev.date < todayET) {
      return {
        ...ev,
        state: 'resolved',
        status: ev.kind === 'rule' ? '期限已按期届满' : '日程已按期举行',
      };
    }
    return ev;
  });

  if (!prevSnap || !Array.isArray(prevSnap.events) || !prevSnap.events.length) {
    return { ...catSnap, events: normalizedEvents };
  }
  const prevById = new Map(prevSnap.events.map(e => [e.id, e]));
  const freshChanges = [];

  const events = normalizedEvents.map(ev => {
    const prev = prevById.get(ev.id);
    if (!prev) {
      if (ev.date >= minRecentDate) {
        const next = { ...ev, updatedAt: nowIso, changeKind: 'added' };
        freshChanges.push({
          id: `${ev.id}:added:${nowIso}`,
          eventId: ev.id,
          title: ev.title,
          kind: 'added',
          at: nowIso,
          newDate: ev.date,
          newTime: ev.time,
          stars: ev.stars,
        });
        return next;
      }
      return ev;
    }
    const scheduleMoved =
      [ev.state, prev.state].includes('scheduled') &&
      (ev.date !== prev.date || (ev.time || '') !== (prev.time || ''));
    const cancelledNow = ev.state === 'cancelled' && prev.state !== 'cancelled';
    const contentUpdated =
      ev.date !== prev.date || ev.state !== prev.state || ev.status !== prev.status;

    if (cancelledNow || scheduleMoved || contentUpdated) {
      const kind = cancelledNow ? 'cancelled' : scheduleMoved ? 'rescheduled' : 'updated';
      if (ev.date >= minRecentDate || kind === 'rescheduled' || kind === 'cancelled') {
        const next = {
          ...ev,
          updatedAt: nowIso,
          changeKind: kind,
          previousDate: kind === 'rescheduled' && prev.date !== ev.date ? prev.date : ev.previousDate || prev.previousDate,
        };
        freshChanges.push({
          id: `${ev.id}:${kind}:${nowIso}`,
          eventId: ev.id,
          title: ev.title,
          kind,
          at: nowIso,
          oldDate: prev.date,
          oldTime: prev.time,
          newDate: ev.date,
          newTime: ev.time,
          stars: ev.stars,
        });
        return next;
      }
    }

    const next = { ...ev };
    if (prev.updatedAt) next.updatedAt = prev.updatedAt;
    else delete next.updatedAt;
    if (prev.changeKind) next.changeKind = prev.changeKind;
    else delete next.changeKind;
    return next;
  });

  const mergedChangesMap = new Map();
  for (const ch of [...freshChanges, ...(prevSnap.changes || []), ...(catSnap.changes || [])]) {
    const dedupKey = `${ch.eventId}:${ch.kind}:${ch.newDate || ''}`;
    if (!mergedChangesMap.has(dedupKey)) mergedChangesMap.set(dedupKey, ch);
  }
  const changes = [...mergedChangesMap.values()]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 100);

  return { ...catSnap, events, changes };
}

function reconcileCalendarWithPrevious(calSnap, prevSnap, nowIso, todayET) {
  if (!prevSnap || !Array.isArray(prevSnap.events) || !prevSnap.events.length) return calSnap;
  const prevById = new Map(prevSnap.events.map(e => [e.id, e]));
  const prevByKindDate = new Map(prevSnap.events.map(e => [`${e.kind}:${e.date}`, e]));
  const freshChanges = [];

  const events = calSnap.events.map(ev => {
    const prev = prevById.get(ev.id) || prevByKindDate.get(`${ev.kind}:${ev.date}`);
    if (!prev) {
      if (ev.date >= todayET) {
        const next = { ...ev, updatedAt: nowIso, changeKind: 'added' };
        freshChanges.push({
          id: `${ev.id}:added::${ev.date}`,
          eventId: ev.id,
          title: ev.title,
          kind: 'added',
          newDate: ev.date,
          at: nowIso,
        });
        return next;
      }
      return ev;
    }
    const cancelledNow = ev.status === 'cancelled' && prev.status !== 'cancelled';
    const rescheduledNow = prev.date !== ev.date;
    const timeChanged = (prev.time || '') !== (ev.time || '');
    if (cancelledNow || rescheduledNow || timeChanged) {
      const kind = cancelledNow ? 'cancelled' : 'rescheduled';
      const next = {
        ...ev,
        updatedAt: nowIso,
        changeKind: kind,
        previousDate: rescheduledNow ? prev.date : ev.previousDate || prev.previousDate,
      };
      freshChanges.push({
        id: `${ev.id}:${kind}:${prev.date || ''}:${ev.date}`,
        eventId: ev.id,
        title: ev.title,
        kind,
        oldDate: prev.date,
        newDate: ev.date,
        at: nowIso,
      });
      return next;
    }

    const next = { ...ev };
    if (prev.updatedAt) next.updatedAt = prev.updatedAt;
    else delete next.updatedAt;
    if (prev.changeKind) next.changeKind = prev.changeKind;
    else delete next.changeKind;
    return next;
  });

  const mergedChangesMap = new Map();
  for (const ch of [...freshChanges, ...(prevSnap.changes || []), ...(calSnap.changes || [])]) {
    const dedupKey = `${ch.eventId}:${ch.kind}:${ch.newDate || ''}`;
    if (!mergedChangesMap.has(dedupKey)) mergedChangesMap.set(dedupKey, ch);
  }
  const changes = [...mergedChangesMap.values()]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 100);

  return { ...calSnap, events, changes };
}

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

  const [rawCalSnap, rawCatSnap, macroSnap, tempSnap, briefData, alertCfg] = await Promise.all([
    readCalendarSnapshot(env),
    catalysts.read(env),
    macroService.read(env),
    temperatureEngine.readSnapshot(env),
    alertService.readBriefing(env),
    alertService.readPublicConfig(env),
  ]);

  const now = new Date();
  const nowIso = now.toISOString();
  const todayET = nyParts(now).dateKey;
  const minRecentDate = shiftDate(todayET, -21);

  const calSnap = reconcileCalendarWithPrevious(rawCalSnap, prevCalSnap, nowIso, todayET);
  const catSnap = reconcileCatalystsWithPrevious(rawCatSnap, prevCatSnap, nowIso, minRecentDate, todayET);
  const nextReviewBundle = prevReviewBundle
    ? temperatureEngine.syncReviewArchives(prevReviewBundle, { now })
    : null;

  // Enrich briefing events with updatedAt & changeKind so Briefing & Watchlist Ribbon also display circled 新 badges
  const updateMetaById = new Map();
  for (const ev of catSnap.events) {
    if (ev.updatedAt) updateMetaById.set(ev.id, { updatedAt: ev.updatedAt, changeKind: ev.changeKind });
  }
  for (const ev of calSnap.events) {
    if (ev.updatedAt) {
      updateMetaById.set(ev.id, { updatedAt: ev.updatedAt, changeKind: ev.changeKind });
      updateMetaById.set(`official-${ev.id}`, { updatedAt: ev.updatedAt, changeKind: ev.changeKind });
    }
  }
  const enrichEventList = list =>
    Array.isArray(list)
      ? list.map(item => (item && updateMetaById.has(item.id) ? { ...item, ...updateMetaById.get(item.id) } : item))
      : list;
  if (briefData?.briefing) {
    briefData.briefing.upcomingHighStars = enrichEventList(briefData.briefing.upcomingHighStars);
    briefData.briefing.recentCatalysts = enrichEventList(briefData.briefing.recentCatalysts);
    briefData.briefing.insiderBuys = enrichEventList(briefData.briefing.insiderBuys);
    if (Array.isArray(briefData.briefing.focusWatchlist)) {
      briefData.briefing.focusWatchlist = briefData.briefing.focusWatchlist.map(w => ({
        ...w,
        latestEvents: enrichEventList(w.latestEvents),
      }));
    }
  }

  const writes = [
    writeFile(path.join(outStaticDir, 'calendar.json'), JSON.stringify(calSnap), 'utf8'),
    writeFile(path.join(outStaticDir, 'catalysts.json'), JSON.stringify(catSnap), 'utf8'),
    writeFile(path.join(outStaticDir, 'macro.json'), JSON.stringify(macroSnap), 'utf8'),
    writeFile(path.join(outStaticDir, 'briefing.json'), JSON.stringify(briefData), 'utf8'),
    writeFile(path.join(outStaticDir, 'alerts-config.json'), JSON.stringify({ ...alertCfg, staticHost: true, lastPatrol: patrolReport }), 'utf8'),
    writeFile(path.join(root, 'public/research/temperature-snapshot.json'), JSON.stringify(tempSnap), 'utf8'),
  ];
  if (nextReviewBundle) {
    writes.push(writeFile(path.join(root, 'public/research/review-archives.json'), JSON.stringify(nextReviewBundle), 'utf8'));
  }
  await Promise.all(writes);

  const newCatCount = catSnap.events.filter(e => e.updatedAt === nowIso).length;
  const newCalCount = calSnap.events.filter(e => e.updatedAt === nowIso).length;
  console.log(
    `Exported static API snapshots: calendar(${calSnap.events.length}, new/updated=${newCalCount}), catalysts(${catSnap.events.length}, new/updated=${newCatCount}), macro(${macroSnap.items.length}), temperature(asOf=${tempSnap.analysisAsOf}, stocks=${tempSnap.stocks.length}), reviewArchives(${nextReviewBundle?.dates?.length || 0} days up to ${nextReviewBundle?.dates?.at(-1)}), briefing(${briefData.briefing?.dateET}).`
  );
} finally {
  DB.close();
}
