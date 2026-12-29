function createCatalystScanner(feeds, scanSource, baseline) {
  const hour = 60 * 60 * 1000;
  const local = new Map();
  const inFlight = new WeakMap();
  const seedById = new Map(baseline.events.map(event => [event.id, event]));
  const baselineSource = {
    id: 'verified-baseline',
    name: '首批人工核验',
    url: '',
    status: 'ok',
    lastAttemptAt: null,
    lastSuccessAt: baseline.verifiedAt,
    count: baseline.events.length,
  };

  function emptySource(feed) {
    return {...feed, status: 'never', lastAttemptAt: null, lastSuccessAt: null, count: 0};
  }

  async function readRows(env) {
    if (!env.DB) return new Map(local);
    const {results} = await env.DB.prepare('SELECT source, payload FROM icmf_catalyst_snapshots').all();
    return new Map(results.map(row => [row.source, JSON.parse(row.payload)]));
  }

  async function writeRow(env, id, row, old) {
    const stamp = row.source.lastAttemptAt;
    if (!env.DB) {
      if (local.get(id) === old) local.set(id, row);
      return;
    }
    await env.DB.prepare(`
      INSERT INTO icmf_catalyst_snapshots (source, payload, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(source) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
      WHERE icmf_catalyst_snapshots.updated_at = ? AND excluded.updated_at > icmf_catalyst_snapshots.updated_at
    `).bind(id, JSON.stringify(row), stamp, old?.source.lastAttemptAt ?? null).run();
  }

  function mergeEvent(curated, scanned) {
    if (!curated) return scanned;
    const sameDate = curated.date === scanned.date;
    const confirmedHistory = sameDate && ['resolved', 'published'].includes(curated.state) &&
      scanned.state !== 'cancelled' && ['watch', 'scheduled'].includes(scanned.state);
    if (confirmedHistory || (curated.kind==='bill' && scanned.date<=curated.date)) {
      return {...scanned, ...curated, sources: mergeLinks(curated.sources, scanned.sources)};
    }
    return {
      ...curated,
      ...scanned,
      title: curated.kind === 'bill' && scanned.date > curated.date ? scanned.title : curated.title,
      summary: sameDate && curated.state === scanned.state ? curated.summary : scanned.summary,
      watch: curated.watch,
      time: scanned.time || (sameDate ? curated.time : undefined),
      stars: Math.max(curated.stars, scanned.stars),
      sources: mergeLinks(scanned.sources, curated.sources),
    };
  }

  function mergeLinks(primary, extra) {
    return [...new Map([...extra, ...primary].map(source => [source.url, source])).values()]
      .sort((a, b) => Number(!primary.some(s => s.url === a.url)) - Number(!primary.some(s => s.url === b.url)));
  }

  function changeFor(old, event, at) {
    let kind;
    if (event.state === 'cancelled' && old?.state !== 'cancelled') kind = 'cancelled';
    else if (!old) kind = 'added';
    else if (([event.state,old.state].includes('scheduled')) && (event.date !== old.date || event.time !== old.time)) kind = 'rescheduled';
    else if (event.date !== old.date || event.state !== old.state || (event.revisionKey !== old.revisionKey && old.revisionKey)) kind = 'updated';
    if (!kind) return null;
    return {
      id: [event.id, kind, at].join(':'),
      eventId: event.id,
      title: event.title,
      kind,
      at,
      oldDate: old?.date,
      oldTime: old?.time,
      newDate: event.date,
      newTime: event.time,
      stars: event.stars,
    };
  }

  async function read(env = {}) {
    const rows = await readRows(env);
    const sources = feeds.map(feed => rows.get(feed.id)?.source || emptySource(feed));
    const events = new Map(seedById);
    const changes = new Map();
    for (const feed of feeds) {
      const row = rows.get(feed.id);
      for (const event of row?.events || []) events.set(event.id, event);
      for (const change of row?.changes || []) changes.set(change.id, change);
    }
    return {
      events: [...events.values()].sort((a, b) => b.date.localeCompare(a.date) || b.stars - a.stars || a.id.localeCompare(b.id)),
      sources: [...sources, baselineSource],
      changes: [...changes.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100),
      updatedAt: sources.map(source => source.lastAttemptAt).filter(Boolean).sort().at(-1) ?? null,
      durable: Boolean(env.DB),
    };
  }

  async function refreshFeed(feed, old, env, now, fetchImpl) {
    const at = now.toISOString();
    const current = new Map((old?.events || []).map(event => [event.id, event]));
    try {
      const fresh = await scanSource(feed.id, {env, now, fetchImpl});
      if (!Array.isArray(fresh)) throw new Error('来源未返回可验证的事件清单');
      const changes = [];
      for (const raw of fresh) {
        if (!raw || !raw.id || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date) ||
            !raw.state || !raw.sources?.length || !raw.sources.every(link => link.url?.startsWith('https://'))) {
          throw new Error('来源返回的事件缺少编号、日期、状态或原始出处');
        }
        const curated = seedById.get(raw.id);
        const prior = current.get(raw.id) || curated;
        // Provider status can lag a verified later legislative action.
        if (raw.kind==='bill' && prior && prior.date>raw.date && prior!==curated) continue;
        const event = mergeEvent(curated, raw);
        event.verifiedAt = at;
        const change = changeFor(prior, event, at);
        event.previousDate = change?.kind==='rescheduled' && prior.date!==event.date ? prior.date : prior?.previousDate;
        if (change) {
          event.updatedAt = at;
          event.changeKind = change.kind;
          changes.push(change);
        } else {
          if (prior?.updatedAt) event.updatedAt = prior.updatedAt;
          if (prior?.changeKind) event.changeKind = prior.changeKind;
        }
        current.set(event.id, event);
      }
      const events = [...current.values()].sort((a, b) => b.date.localeCompare(a.date) || b.stars - a.stars).slice(0, 400);
      await writeRow(env, feed.id, {
        source: {...emptySource(feed), status:'ok', lastSuccessAt: at, lastAttemptAt: at, count: fresh.length},
        events,
        changes: [...changes, ...(old?.changes || [])].slice(0, 100),
      }, old);
    } catch (error) {
      await writeRow(env, feed.id, {
        source: {...(old?.source || emptySource(feed)), status:'error', lastAttemptAt:at, error:String(error?.message || error).replace(/https?:\/\/\S+/g,'[来源链接]').slice(0, 220)},
        events: old?.events || [],
        changes: old?.changes || [],
      }, old);
    }
  }

  async function refresh(env = {}, options = {}) {
    const key = env.DB || local;
    const running = inFlight.get(key);
    if (running) return running;
    const task = (async () => {
      const now = options.now ?? new Date();
      const rows = await readRows(env);
      await Promise.all(feeds.map(feed => {
        const old = rows.get(feed.id);
        const ttl = options.force ? 5 * 60_000 : old?.source.status === 'error' ? hour : 4 * hour;
        if (old?.source.lastAttemptAt && now.getTime() - Date.parse(old.source.lastAttemptAt) < ttl) return;
        return refreshFeed(feed, old, env, now, options.fetchImpl);
      }));
      return read(env);
    })();
    inFlight.set(key, task);
    try { return await task; }
    finally { inFlight.delete(key); }
  }

  function json(value, status = 200) {
    return new Response(JSON.stringify(value), {status, headers:{
      'Content-Type':'application/json; charset=utf-8',
      'Cache-Control':'private, no-store',
      'X-Content-Type-Options':'nosniff',
    }});
  }

  async function handle(request, env = {}) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/catalysts' && url.pathname !== '/api/catalysts/refresh') return null;
    try {
      if (url.pathname === '/api/catalysts') return request.method === 'GET' ?
        json(await read(env)) : json({error:'仅支持读取'}, 405);
      if (request.method !== 'POST') return json({error:'仅支持 POST'}, 405);
      if (request.headers.get('origin') !== url.origin) return json({error:'刷新必须从本站发起'}, 403);
      return json(await refresh(env, {force:true}));
    } catch {
      return json({error:'事件扫描存储暂不可用，保留已读取的事件'}, 503);
    }
  }

  return {read, refresh, handle};
}

export {createCatalystScanner};
