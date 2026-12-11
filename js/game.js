(function () {
  const STORAGE_KEY = 'binbin-home-v1';
  const { OUTFITS, ACTIVITIES, resolve } = window.BinbinAssets;
  const Schedule = window.BinbinSchedule;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const ui = {
    door: $('#screen-door'),
    room: $('#screen-room'),
    doorClock: $('#door-clock'),
    doorHint: $('#door-hint'),
    doorActivity: $('#door-activity-hint'),
    btnEnter: $('#btn-enter'),
    btnLeave: $('#btn-leave'),
    btnDiary: $('#btn-diary'),
    activityLabel: $('#activity-label'),
    roomClock: $('#room-clock'),
    speech: $('#speech'),
    speechText: $('#speech-text'),
    sceneA: $('#scene-a'),
    sceneB: $('#scene-b'),
    videoA: $('#video-a'),
    videoB: $('#video-b'),
    sceneWrap: $('#scene-wrap'),
    sheetWardrobe: $('#sheet-wardrobe'),
    sheetDiary: $('#sheet-diary'),
    outfitGrid: $('#outfit-grid'),
    diaryList: $('#diary-list'),
    toast: $('#toast'),
    bars: {
      mood: $('#bar-mood'),
      energy: $('#bar-energy'),
      hunger: $('#bar-hunger'),
      bond: $('#bar-bond'),
    },
  };

  let state = load();
  let inRoom = false;
  let sceneToggle = false;
  let sceneGen = 0;
  let speechTimer = null;
  let toastTimer = null;
  let returningFromOuting = false;

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return Schedule.defaultState(Date.now());
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1) return Schedule.defaultState(Date.now());
      return parsed;
    } catch {
      return Schedule.defaultState(Date.now());
    }
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function syncClock() {
    const hk = Schedule.hkNow();
    ui.doorClock.textContent = hk.hhmm;
    ui.roomClock.textContent = hk.hhmm + ' 香港';
  }

  function refreshAwayHint() {
    const a = state.activity;
    if (a === 'outing') {
      ui.doorHint.textContent = '門上貼住小字：出咗街，陣間返';
      ui.doorActivity.textContent = '入去嘅時候佢會返嚟打招呼';
    } else if (a === 'sleeping') {
      ui.doorHint.textContent = '入面好靜，可能瞓緊';
      ui.doorActivity.textContent = '而家大概：瞓覺';
    } else {
      ui.doorHint.textContent = '彬彬喺屋企';
      ui.doorActivity.textContent = '而家大概：' + (ACTIVITIES[a]?.label || a);
    }
  }

  function renderStats() {
    const s = state.stats;
    ui.bars.mood.style.width = s.mood + '%';
    ui.bars.energy.style.width = s.energy + '%';
    ui.bars.hunger.style.width = s.hunger + '%';
    ui.bars.bond.style.width = s.bond + '%';
  }

  function showSpeech(text, ms = 3200) {
    ui.speechText.textContent = text;
    ui.speech.hidden = false;
    clearTimeout(speechTimer);
    speechTimer = setTimeout(() => { ui.speech.hidden = true; }, ms);
  }

  function showToast(text) {
    ui.toast.textContent = text;
    ui.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { ui.toast.hidden = true; }, 2200);
  }

  function deactivateAllScenes() {
    for (const el of [ui.sceneA, ui.sceneB, ui.videoA, ui.videoB]) {
      el.classList.remove('active');
      el.style.animation = '';
      el.onload = null;
      el.onloadeddata = null;
      if (el.tagName === 'VIDEO') {
        try { el.pause(); } catch (_) {}
      }
    }
  }

  function setScene(outfit, activity, { forceStill = false } = {}) {
    const res = resolve(outfit, activity);
    ui.activityLabel.textContent = res.label || ACTIVITIES[activity]?.label || '';

    if (res.motion === 'away') {
      return res;
    }

    const gen = ++sceneGen;
    const useVideo = !forceStill && res.motion === 'video' && res.video;
    const nextIsA = !sceneToggle;
    sceneToggle = !sceneToggle;

    const img = nextIsA ? ui.sceneA : ui.sceneB;
    const vid = nextIsA ? ui.videoA : ui.videoB;

    deactivateAllScenes();

    if (useVideo) {
      // Show still immediately, then swap to video when ready
      if (res.still) {
        img.src = res.still;
        img.classList.add('active');
      }
      vid.poster = res.still || '';
      const play = () => {
        if (gen !== sceneGen) return; // stale
        deactivateAllScenes();
        vid.classList.add('active');
        vid.play().catch(() => {});
        ui.sceneWrap.classList.remove('ken-on');
      };
      vid.onloadeddata = play;
      vid.src = res.video;
      vid.load();
      if (vid.readyState >= 2) play();
    } else {
      // Stop videos fully so they cannot resurrect
      ui.videoA.removeAttribute('src');
      ui.videoB.removeAttribute('src');
      try { ui.videoA.load(); ui.videoB.load(); } catch (_) {}
      const show = () => {
        if (gen !== sceneGen) return;
        deactivateAllScenes();
        img.classList.add('active');
        if (res.motion === 'kenburns') {
          ui.sceneWrap.classList.add('ken-on');
          img.style.animation = 'breath 8s ease-in-out infinite alternate';
        } else {
          ui.sceneWrap.classList.remove('ken-on');
        }
      };
      img.onload = show;
      img.src = res.still;
      if (img.complete && img.naturalWidth) show();
    }
    return res;
  }

  function enterRoom() {
    const wasOuting = state.activity === 'outing';
    inRoom = true;
    ui.door.classList.remove('active');
    ui.door.hidden = true;
    ui.room.hidden = false;
    requestAnimationFrame(() => ui.room.classList.add('active'));

    state.lastVisit = Date.now();

    if (wasOuting) {
      returningFromOuting = true;
      state.activity = 'returned';
      state.diary.push({
        t: Date.now(),
        hhmm: Schedule.hkNow().hhmm,
        activity: 'returned',
        text: Schedule.hkNow().hhmm + '　返到屋企見你',
      });
      setScene(state.outfit, 'returned');
      showSpeech(pick([
        '啱啱返嚟，見到你真好。',
        '出咗陣街，你嚟得好啱時間。',
        '返到啦～今日攰少少，不過心情幾好。',
      ]));
      setTimeout(() => {
        if (!inRoom) return;
        returningFromOuting = false;
        state.activity = 'greeting';
        setScene(state.outfit, 'greeting');
        showSpeech('歡迎返嚟我屋企。');
        save();
      }, 4200);
    } else if (state.activity === 'sleeping') {
      setScene(state.outfit, 'sleeping');
      showSpeech(pick([
        '……嗯？你嚟咗呀……',
        '我瞓緊……你輕聲啲啦。',
        '五分鐘就起……真係……',
      ]));
    } else {
      // Appear / greet then settle back to current activity
      const current = state.activity;
      setScene(state.outfit, 'greeting');
      showSpeech(pick(greetLines(current)));
      setTimeout(() => {
        if (!inRoom || returningFromOuting) return;
        // Only settle back if schedule/user hasn't changed activity since enter
        if (state.activity === current && current !== 'greeting') {
          setScene(state.outfit, current);
        } else if (state.activity !== 'greeting' && state.activity !== 'returned') {
          setScene(state.outfit, state.activity);
        }
      }, 2800);
    }

    renderStats();
    updateDock();
    maybeShowDiaryOnEnter(wasOuting);
    save();
  }

  function leaveRoom() {
    inRoom = false;
    returningFromOuting = false;
    ui.room.classList.remove('active');
    setTimeout(() => {
      ui.room.hidden = true;
      ui.door.hidden = false;
      requestAnimationFrame(() => ui.door.classList.add('active'));
    }, 280);
    ui.speech.hidden = true;
    // pause videos
    ui.videoA.pause();
    ui.videoB.pause();
    refreshAwayHint();
    save();
  }

  function greetLines(activity) {
    const base = [
      '你嚟啦？等你好耐。',
      '返嚟見吓我？開心。',
      '嗨～今日過得點？',
    ];
    const by = {
      reading: ['我睇緊書，你坐低啦。', '呢本幾好看，你要唔要一齊睇？'],
      music: ['我聽緊歌，耳機借你一半？', '呢首歌啱晒放空。'],
      exercise: ['啱啱做完伸展，感覺清醒咗。', '陪我做多兩個動作？'],
      dance: ['練緊舞，你嚟得正好俾啲意見。', '呢段動作仲未熟……'],
      walking: ['喺房行下，諗緊今晚食咩。', '行行吓就見到你。'],
      sleeping: ['……你嚟咗呀。'],
    };
    return (by[activity] || []).concat(base);
  }

  function maybeShowDiaryOnEnter(wasOuting) {
    const since = state.lastVisit;
    // Always allow diary button; auto-open if away > 25 min or was out
    const elapsed = state.diary.filter((d) => !since || d.t > since - 60000);
    if (wasOuting || elapsed.length >= 2) {
      setTimeout(() => openDiary(true), 900);
    }
  }

  function openDiary(auto) {
    const list = ui.diaryList;
    list.innerHTML = '';
    const items = state.diary.slice(-12).reverse();
    if (!items.length) {
      list.innerHTML = '<p class="diary-empty">暫時未有紀錄</p>';
    } else {
      for (const d of items) {
        const li = document.createElement('li');
        const act = ACTIVITIES[d.activity];
        li.innerHTML = `<span class="time">${d.hhmm || ''}</span><span class="body">${d.text.replace(/^\d{2}:\d{2}\s*/, '') || act?.diary || d.activity}</span>`;
        list.appendChild(li);
      }
    }
    ui.sheetDiary.hidden = false;
    if (auto) showToast('你唔喺度嗰陣，佢寫低咗日記');
  }

  function openWardrobe() {
    const grid = ui.outfitGrid;
    grid.innerHTML = '';
    Object.values(OUTFITS).forEach((o) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'outfit-card' + (state.outfit === o.id ? ' selected' : '');
      btn.innerHTML = `<img src="${o.thumb}" alt="${o.label}" /><div class="label">${o.label}</div>`;
      btn.addEventListener('click', () => {
        state.outfit = o.id;
        save();
        // Update scene for current activity in new outfit
        const act = inRoom
          ? (state.activity === 'outing' ? 'greeting' : state.activity)
          : 'greeting';
        if (inRoom) setScene(state.outfit, act === 'outing' ? 'greeting' : act);
        openWardrobe(); // refresh selection
        showSpeech(pick([
          '呢套幾襯今日氣氛。',
          '換好啦，感覺唔同咗少少。',
          '多謝你幫我揀衫。',
        ]));
        showToast('已換：' + o.label);
      });
      grid.appendChild(btn);
    });
    ui.sheetWardrobe.hidden = false;
  }

  function closeSheets() {
    ui.sheetWardrobe.hidden = true;
    ui.sheetDiary.hidden = true;
  }

  function updateDock() {
    const sleeping = state.activity === 'sleeping';
    $$('.dock-btn').forEach((btn) => {
      const act = btn.dataset.act;
      btn.classList.toggle('disabled', sleeping && !['blanket', 'note', 'wardrobe', 'talk'].includes(act));
    });
  }

  function applyInteraction(kind) {
    if (!inRoom) return;
    const s = state.stats;
    const lines = {
      talk: {
        fn: () => {
          s.bond += 3; s.mood += 2;
          return pick([
            '同你傾偈就舒服啲。',
            '今日練習都幾順，你呢？',
            '你返嚟我就安心少少。',
            '其實我有時會自己講對白練感覺……你唔好笑我。',
            state.activity === 'sleeping' ? '……我仲好瞓，不過聽得出你聲音。' : '得閒多啲過嚟坐啦。',
          ]);
        },
      },
      snack: {
        fn: () => {
          if (s.hunger > 92) return '我而家唔肚餓，多謝你呀。';
          s.hunger += 14; s.mood += 4; s.bond += 2;
          return pick([
            '謝謝！呢件小食啱晒。',
            '你記得我鍾意甜少少嗰款。',
            '食完精神返嚟啦。',
          ]);
        },
      },
      music: {
        fn: () => {
          s.mood += 6; s.bond += 3; s.energy += 1;
          state.activity = 'music';
          setScene(state.outfit, 'music');
          return pick([
            '一齊聽呢首啦，輕鬆啲。',
            '你揀歌都幾準。',
            '耳機分你一邊，慢慢聽。',
          ]);
        },
      },
      cheer: {
        fn: () => {
          s.mood += 8; s.bond += 4; s.energy += 2;
          if (state.activity !== 'dance') {
            state.activity = 'dance';
            setScene(state.outfit, 'dance');
          }
          return pick([
            '有你拍手我胆子大咗。',
            '再試多一次！睇我呢步。',
            '哈哈，你拍得好齊。',
          ]);
        },
      },
      blanket: {
        fn: () => {
          if (state.activity !== 'sleeping') {
            return pick(['我而家未瞓，不過多謝你關心。', '蓋被？那我係咪應該躺低先……']);
          }
          s.mood += 5; s.bond += 5; s.energy += 3;
          return pick([
            '……暖咗，謝謝。',
            '你動作好輕，我繼續瞓啦。',
            '嗯……晚安。',
          ]);
        },
      },
      note: {
        fn: () => {
          s.bond += 4; s.mood += 3;
          state.notesLeft = (state.notesLeft || 0) + 1;
          return pick([
            '我睇到你留低嘅字，會收好。',
            '紙條寫得好暖，謝謝你。',
            '下次你唔喺度，我都會记得有人掛住我。',
          ]);
        },
      },
    };

    const handler = lines[kind];
    if (!handler) return;
    const text = handler.fn();
    state.stats = Schedule.clampStats(s);
    renderStats();
    updateDock();
    showSpeech(text);
    save();
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function tick() {
    const before = state.activity;
    const wasOuting = before === 'outing';
    state = Schedule.advance(state, Date.now());
    syncClock();
    renderStats();

    if (!inRoom) {
      refreshAwayHint();
    } else if (!returningFromOuting) {
      // If schedule changed while visiting, gently update (except forced greeting windows)
      if (state.activity !== before && state.activity !== 'outing') {
        setScene(state.outfit, state.activity);
        updateDock();
      } else if (state.activity === 'outing') {
        // He decided to go out while you're in the room — soft message, stay on greeting-ish
        showToast('佢想出街透氣，不過見你喺度就留低先');
        state.activity = before === 'outing' ? 'walking' : before;
      }
    }

    // If he comes back from outing while door closed, diary already updated
    if (!inRoom && wasOuting && state.activity !== 'outing') {
      refreshAwayHint();
    }
    save();
  }

  // Wire events
  ui.btnEnter.addEventListener('click', enterRoom);
  ui.btnLeave.addEventListener('click', leaveRoom);
  ui.btnDiary.addEventListener('click', () => openDiary(false));
  $$('[data-close]').forEach((el) => el.addEventListener('click', closeSheets));
  $$('.dock-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === 'wardrobe') openWardrobe();
      else applyInteraction(act);
    });
  });

  // Boot: advance from persisted time
  state = Schedule.advance(state, Date.now());
  syncClock();
  refreshAwayHint();
  renderStats();
  save();

  // Expose for screenshots / debug
  window.__binbin = {
    get state() { return state; },
    enterRoom,
    leaveRoom,
    openWardrobe,
    openDiary,
    setActivity(a) { state.activity = a; setScene(state.outfit, a); updateDock(); save(); },
    setOutfit(o) { state.outfit = o; if (inRoom) setScene(o, state.activity === 'outing' ? 'greeting' : state.activity); save(); },
    tick,
  };

  setInterval(tick, 30000);
  setInterval(syncClock, 10000);
})();
