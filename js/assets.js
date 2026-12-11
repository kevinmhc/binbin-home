/* Asset map for 彬彬的家 — prefer outfit×activity stills; casual activities may use loops */
window.BinbinAssets = (function () {
  const OUTFITS = {
    casual: { id: 'casual', label: '日常服', thumb: 'assets/binbin-casual-greeting.jpg' },
    formal: { id: 'formal', label: '禮服', thumb: 'assets/binbin-formal-standing.jpg' },
    school: { id: 'school', label: '校服', thumb: 'assets/binbin-school-standing.jpg' },
    swim: { id: 'swim', label: '泳褲', thumb: 'assets/binbin-swim-standing.jpg' },
    sports: { id: 'sports', label: '運動服', thumb: 'assets/binbin-sports-standing.jpg' },
  };

  const ACTIVITIES = {
    greeting: { id: 'greeting', label: '打招呼', diary: '同你打招呼' },
    reading: { id: 'reading', label: '睇書', diary: '喺房睇書' },
    music: { id: 'music', label: '聽歌', diary: '戴住耳機聽歌' },
    exercise: { id: 'exercise', label: '做運動', diary: '喺房做伸展' },
    dance: { id: 'dance', label: '練舞', diary: '自己練舞' },
    walking: { id: 'walking', label: '散步', diary: '喺房慢慢行' },
    sleeping: { id: 'sleeping', label: '瞓緊覺', diary: '瞓咗一覺' },
    outing: { id: 'outing', label: '出咗街', diary: '出咗街行下' },
    returned: { id: 'returned', label: '啱啱返嚟', diary: '返到屋企' },
  };

  // stills: outfit -> activity -> path
  const STILLS = {
    casual: {
      greeting: 'assets/binbin-casual-greeting.jpg',
      reading: 'assets/binbin-casual-reading.jpg',
      music: 'assets/binbin-casual-music.jpg',
      exercise: 'assets/binbin-casual-exercise.jpg',
      dance: 'assets/binbin-casual-dance.jpg',
      walking: 'assets/binbin-casual-walking.jpg',
      sleeping: 'assets/binbin-casual-sleeping.jpg',
      returned: 'assets/binbin-casual-returned.jpg',
      standing: 'assets/binbin-casual-greeting.jpg',
    },
    formal: {
      greeting: 'assets/binbin-formal-greeting.jpg',
      reading: 'assets/binbin-formal-reading.jpg',
      standing: 'assets/binbin-formal-standing.jpg',
    },
    school: {
      greeting: 'assets/binbin-school-greeting.jpg',
      music: 'assets/binbin-school-music.jpg',
      standing: 'assets/binbin-school-standing.jpg',
    },
    swim: {
      greeting: 'assets/binbin-swim-greeting.jpg',
      walking: 'assets/binbin-swim-walking.jpg',
      standing: 'assets/binbin-swim-standing.jpg',
    },
    sports: {
      greeting: 'assets/binbin-sports-greeting.jpg',
      exercise: 'assets/binbin-sports-exercise.jpg',
      dance: 'assets/binbin-sports-dance.jpg',
      standing: 'assets/binbin-sports-standing.jpg',
    },
  };

  // videos only for casual (viable loops)
  const VIDEOS = {
    // Loops only when mid-frame face vs still cos >= ~0.95
    casual: {
      greeting: 'assets/binbin-casual-greeting-loop.mp4',
      reading: 'assets/binbin-casual-reading-loop.mp4',
      music: 'assets/binbin-casual-music-loop.mp4',
      // exercise: kenburns — loop mid-face drifted (<0.95)
      dance: 'assets/binbin-casual-dance-loop.mp4',
      walking: 'assets/binbin-casual-walking-loop.mp4',
      sleeping: 'assets/binbin-casual-sleeping-loop.mp4',
      returned: 'assets/binbin-casual-returned-loop.mp4',
    },
    swim: {
      standing: 'assets/binbin-swim-standing-loop.mp4',
      walking: 'assets/binbin-swim-walking-loop.mp4',
    },
  };

  // When outfit lacks an activity still, map to closest available key for that outfit
  const FALLBACK_ORDER = ['greeting', 'standing', 'walking', 'reading', 'music', 'exercise', 'dance', 'sleeping', 'returned'];

  function resolve(outfitId, activityId) {
    const outfit = STILLS[outfitId] ? outfitId : 'casual';
    const stills = STILLS[outfit];
    let still = stills[activityId];
    let usedFallbackStill = false;
    if (!still) {
      for (const key of FALLBACK_ORDER) {
        if (stills[key]) { still = stills[key]; usedFallbackStill = true; break; }
      }
    }
    // Prefer matching casual activity still if current outfit missing that activity
    // (except for greeting/returned when outfit has greeting)
    if (usedFallbackStill && activityId !== 'outing' && STILLS.casual[activityId]) {
      // Keep outfit-specific greeting/standing for wardrobe feel when activity is greeting
      if (activityId === 'greeting' && stills.greeting) {
        still = stills.greeting;
        usedFallbackStill = false;
      } else if (['reading', 'music', 'exercise', 'dance', 'walking', 'sleeping'].includes(activityId)) {
        // Prefer outfit-specific activity if present; else keep standing/greeting of that outfit
        // (already set). Optionally blend: for sports exercise/dance we have dedicated stills.
      }
    }

    let video = null;
    let motion = 'still'; // still | video | kenburns
    const outfitVideos = VIDEOS[outfit] || {};
    if (outfitVideos[activityId]) {
      video = outfitVideos[activityId];
      motion = 'video';
    } else if (activityId !== 'outing') {
      motion = 'kenburns';
    }

    if (activityId === 'outing') {
      return {
        still: null,
        video: null,
        motion: 'away',
        label: ACTIVITIES.outing.label,
        usedFallbackStill: false,
      };
    }

    return {
      still,
      video,
      motion,
      label: (ACTIVITIES[activityId] || ACTIVITIES.greeting).label,
      usedFallbackStill,
      outfit,
      activityId,
    };
  }

  return { OUTFITS, ACTIVITIES, STILLS, VIDEOS, resolve };
})();
