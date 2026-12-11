/* Autonomous schedule in Asia/Hong_Kong */
window.BinbinSchedule = (function () {
  const TZ = 'Asia/Hong_Kong';

  function hkNow(ms) {
    const d = new Date(ms ?? Date.now());
    // Format parts in HK
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: TZ,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false, weekday: 'short',
    }).formatToParts(d);
    const get = (t) => parts.find((p) => p.type === t)?.value;
    const hour = Number(get('hour'));
    const minute = Number(get('minute'));
    const second = Number(get('second'));
    return {
      date: d,
      hour, minute, second,
      hhmm: `${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`,
      label: `${get('weekday')} ${get('day')}/${get('month')} ${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}（香港）`,
      dayKey: `${get('year')}-${get('month')}-${get('day')}`,
    };
  }

  // Weighted pools by time of day
  function poolForHour(hour) {
    if (hour >= 0 && hour < 7) return weighted(['sleeping', 80], ['reading', 10], ['music', 10]);
    if (hour >= 7 && hour < 10) return weighted(['exercise', 35], ['reading', 30], ['music', 15], ['walking', 15], ['outing', 5]);
    if (hour >= 10 && hour < 14) return weighted(['dance', 20], ['music', 20], ['reading', 15], ['walking', 15], ['outing', 20], ['exercise', 10]);
    if (hour >= 14 && hour < 18) return weighted(['outing', 25], ['dance', 20], ['music', 20], ['walking', 15], ['reading', 10], ['exercise', 10]);
    if (hour >= 18 && hour < 22) return weighted(['reading', 30], ['music', 30], ['walking', 15], ['dance', 10], ['outing', 10], ['exercise', 5]);
    return weighted(['sleeping', 55], ['reading', 25], ['music', 20]); // 22–24
  }

  function weighted(...pairs) {
    const items = [];
    for (const [id, w] of pairs) for (let i = 0; i < w; i++) items.push(id);
    return items;
  }

  function pick(arr, rng) {
    return arr[Math.floor(rng() * arr.length)];
  }

  // Mulberry32 from seed
  function rngFrom(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // Advance schedule from lastTick to now; append diary entries
  function advance(state, nowMs) {
    const diary = state.diary.slice();
    let activity = state.activity;
    let lastChange = state.lastActivityChange || state.lastTick || nowMs;
    let stats = { ...state.stats };
    const wasAway = activity === 'outing';

    // Change every 18–40 minutes (simulated), but catch up in chunks
    const MIN_GAP = 18 * 60 * 1000;
    const MAX_GAP = 40 * 60 * 1000;
    let cursor = Math.max(state.lastTick || nowMs, nowMs - 12 * 60 * 60 * 1000); // cap catch-up 12h

    while (cursor + MIN_GAP < nowMs) {
      const rng = rngFrom(hashStr(state.dayKey + ':' + cursor));
      const gap = MIN_GAP + Math.floor(rng() * (MAX_GAP - MIN_GAP));
      const nextAt = Math.min(cursor + gap, nowMs);
      // apply decay for the gap
      stats = tickStats(stats, activity, (nextAt - cursor) / 60000);
      cursor = nextAt;
      if (cursor >= nowMs) break;
      if (cursor >= lastChange + MIN_GAP) {
        const hk = hkNow(cursor);
        const pool = poolForHour(hk.hour);
        let next = pick(pool, rng);
        // avoid immediate repeat often
        if (next === activity && rng() < 0.65) next = pick(pool, rng);
        if (next !== activity) {
          activity = next;
          lastChange = cursor;
          diary.push({
            t: cursor,
            hhmm: hk.hhmm,
            activity,
            text: diaryLine(activity, hk),
          });
          // keep diary short
          while (diary.length > 24) diary.shift();
        }
      }
    }

    // final partial tick
    if (state.lastTick && nowMs > state.lastTick) {
      stats = tickStats(stats, activity, (nowMs - Math.max(state.lastTick, cursor - 60000)) / 60000);
    }

    const hk = hkNow(nowMs);
    return {
      ...state,
      activity,
      lastActivityChange: lastChange,
      lastTick: nowMs,
      dayKey: hk.dayKey,
      stats: clampStats(stats),
      diary,
      wasOuting: wasAway && activity !== 'outing',
      isOuting: activity === 'outing',
    };
  }

  function diaryLine(activity, hk) {
    const map = {
      reading: '睇咗一陣書',
      music: '戴耳機聽歌放空',
      exercise: '做咗少少伸展',
      dance: '自己練咗幾步舞',
      walking: '喺房慢慢行咗圈',
      sleeping: '瞓咗一覺',
      outing: '出咗街透氣',
      greeting: '等緊你',
      returned: '返到屋企',
    };
    return `${hk.hhmm}　${map[activity] || activity}`;
  }

  function tickStats(stats, activity, minutes) {
    const m = Math.max(0, minutes);
    const rate = {
      reading:   { mood: +0.04, energy: -0.02, hunger: -0.05, bond: 0 },
      music:     { mood: +0.06, energy: -0.01, hunger: -0.04, bond: 0 },
      exercise:  { mood: +0.08, energy: -0.12, hunger: -0.08, bond: 0 },
      dance:     { mood: +0.10, energy: -0.10, hunger: -0.07, bond: 0 },
      walking:   { mood: +0.03, energy: -0.04, hunger: -0.04, bond: 0 },
      sleeping:  { mood: +0.02, energy: +0.18, hunger: -0.03, bond: 0 },
      outing:    { mood: +0.07, energy: -0.09, hunger: -0.10, bond: 0 },
      greeting:  { mood: 0, energy: -0.01, hunger: -0.02, bond: 0 },
      returned:  { mood: +0.05, energy: -0.03, hunger: -0.03, bond: 0 },
    }[activity] || { mood: 0, energy: -0.02, hunger: -0.03, bond: 0 };

    return {
      mood: stats.mood + rate.mood * m,
      energy: stats.energy + rate.energy * m,
      hunger: stats.hunger + rate.hunger * m,
      bond: stats.bond + rate.bond * m,
    };
  }

  function clampStats(s) {
    const c = (n) => Math.max(5, Math.min(100, Math.round(n)));
    return { mood: c(s.mood), energy: c(s.energy), hunger: c(s.hunger), bond: c(s.bond) };
  }

  function defaultState(nowMs) {
    const hk = hkNow(nowMs);
    const pool = poolForHour(hk.hour);
    const activity = pick(pool, rngFrom(hashStr(hk.dayKey + '-init')));
    return {
      version: 1,
      activity,
      outfit: 'casual',
      lastTick: nowMs,
      lastActivityChange: nowMs,
      lastVisit: null,
      dayKey: hk.dayKey,
      stats: { mood: 72, energy: 68, hunger: 60, bond: 40 },
      diary: [{ t: nowMs, hhmm: hk.hhmm, activity, text: diaryLine(activity, hk) }],
      notesLeft: 0,
    };
  }

  return { TZ, hkNow, advance, defaultState, clampStats, diaryLine };
})();
