/* 音频：WebAudio 实时合成 8bit 音效 / 背景乐，也支持播放音频文件 */
(function () {
  const A = G.audio = { ctx: null, master: null, bgmBus: null, muted: false, bgmOn: false };
  const VOL = 0.6;
  const mf = A.mf = m => 440 * Math.pow(2, (m - 69) / 12);

  // 一段无声的 wav：iPhone 上同时用 <audio> 播放它，网页声音就走「媒体播放」通道，不会被侧边的静音键静掉
  function silentWav() {
    const n = 4000, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
    const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    w(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  function playSilent() {
    try {
      if (!A.silentEl) {
        A.silentEl = new Audio(silentWav());
        A.silentEl.loop = true;
        A.silentEl.setAttribute('playsinline', '');
        A.silentEl.setAttribute('webkit-playsinline', '');
      }
      if (A.silentEl.paused) { const p = A.silentEl.play(); if (p && p.catch) p.catch(() => {}); }
    } catch (e) {}
  }

  // 必须在用户点击/触摸时调用（iOS / 安卓禁止自动播放有声音频）
  A.unlock = function () {
    try {
      playSilent();
      // iOS 16.4+：让网页声音不受静音键影响（要在创建 AudioContext 之前设置）
      try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {}
      if (!A.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        A.ctx = new AC();
        A.master = A.ctx.createGain();
        A.master.gain.value = A.muted ? 0 : VOL;
        A.master.connect(A.ctx.destination);
        A.bgmBus = A.ctx.createGain();   // 背景乐音量
        A.bgmBus.gain.value = 1.4;
        A.bgmBus.connect(A.master);
        const len = A.ctx.sampleRate;
        A.noiseBuf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
        const d = A.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        // 点屏幕之前就该响的背景乐（那时还没法出声），现在补上
        if (A.wantBgm) A.startBgm(A.wantBgm);
      }
      if (A.ctx.state !== 'running') {
        const p = A.ctx.resume();
        if (p && p.catch) p.catch(() => {});
        const s = A.ctx.createBufferSource();
        s.buffer = A.ctx.createBuffer(1, 1, 22050);
        s.connect(A.ctx.destination);
        s.start(0);
      }
    } catch (e) {
      console.warn('audio unlock failed', e);
    }
  };

  // ---------- 合成器 ----------
  function tone(o) {
    if (!A.ctx) return;
    const c = A.ctx, dur = o.dur || 0.1, v = o.vol == null ? 0.15 : o.vol;
    const t = o.t != null ? o.t : c.currentTime + (o.at || 0);
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(o.bus || A.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function noise(o) {
    if (!A.ctx) return;
    const c = A.ctx, dur = o.dur || 0.2, v = o.vol == null ? 0.3 : o.vol;
    const t = o.t != null ? o.t : c.currentTime + (o.at || 0);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = A.noiseBuf;
    f.type = o.filter || 'lowpass';
    f.frequency.setValueAtTime(o.f || 3000, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(o.bus || A.master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  const SFX = {
    blip() { tone({ f: 880, dur: 0.05, vol: 0.1 }); },
    start() {
      [72, 76, 79, 84].forEach((m, i) => tone({ f: mf(m), dur: 0.12, at: i * 0.08, vol: 0.13 }));
      tone({ f: mf(88), dur: 0.45, at: 0.32, vol: 0.13 });
      tone({ type: 'triangle', f: mf(48), dur: 0.6, at: 0.32, vol: 0.35 });
    },
    jump() { tone({ f: 200, f2: 800, dur: 0.18, vol: 0.13 }); },
    coin() {
      tone({ f: 988, dur: 0.08, vol: 0.12 });
      tone({ f: 1319, dur: 0.35, at: 0.08, vol: 0.12 });
    },
    love() {
      [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => tone({ f: mf(m), dur: 0.1, at: i * 0.05, vol: 0.1 }));
    },
    laser() {
      tone({ type: 'sawtooth', f: 1800, f2: 120, dur: 0.28, vol: 0.1 });
      tone({ f: 1200, f2: 80, dur: 0.28, at: 0.02, vol: 0.05 });
    },
    boom() {
      noise({ dur: 0.7, f: 3000, f2: 60, vol: 0.6 });
      tone({ type: 'sine', f: 150, f2: 30, dur: 0.5, vol: 0.5 });
    },
    talk() {
      for (let i = 0; i < 3; i++) tone({ f: mf(G.pick([72, 74, 76, 79, 81])), dur: 0.05, at: i * 0.07, vol: 0.09 });
    },
    spray() { noise({ dur: 0.22, f: 5000, filter: 'highpass', vol: 0.18 }); },
    crunch() { noise({ dur: 0.06, f: 1400, vol: 0.12 }); },
    step() { noise({ dur: 0.04, f: 600, vol: 0.1 }); },
    woof() {
      tone({ f: 480, f2: 260, dur: 0.1, vol: 0.12 });
      tone({ f: 520, f2: 280, dur: 0.1, at: 0.16, vol: 0.12 });
    },
    launch() { tone({ type: 'triangle', f: 400, f2: 1200, dur: 0.45, vol: 0.05 }); },
    burst() {
      noise({ dur: 0.5, f: 2500, f2: 200, vol: 0.35 });
      tone({ type: 'sine', f: 90, f2: 40, dur: 0.3, vol: 0.3 });
      for (let i = 0; i < 4; i++) noise({ at: 0.25 + i * 0.06, dur: 0.03, f: 6000, filter: 'highpass', vol: 0.08 });
    },
    meow() {
      tone({ f: 700, f2: 520, dur: 0.18, vol: 0.07 });
      tone({ f: 540, f2: 780, dur: 0.22, at: 0.16, vol: 0.06 });
    },
    // 摘玫瑰：轻轻「啵」一声
    pick() {
      noise({ dur: 0.05, f: 2500, vol: 0.18 });
      tone({ f: 600, f2: 1100, dur: 0.08, vol: 0.1 });
    },
    // 恶龙的吼叫
    roar() {
      noise({ dur: 1.1, f: 900, f2: 120, vol: 0.55 });
      tone({ type: 'sawtooth', f: 220, f2: 70, dur: 1, vol: 0.18 });
      tone({ type: 'sawtooth', f: 233, f2: 75, dur: 1, vol: 0.12 });
    },
    rumble() { noise({ dur: 1.6, f: 260, f2: 80, vol: 0.5 }); },
    shoot() { tone({ f: 1100, f2: 500, dur: 0.06, vol: 0.05 }); },
    hit() {
      noise({ dur: 0.05, f: 3000, vol: 0.12 });
      tone({ f: 260, f2: 160, dur: 0.05, vol: 0.06 });
    },
    hurt() {
      tone({ type: 'sawtooth', f: 500, f2: 110, dur: 0.3, vol: 0.14 });
      noise({ dur: 0.2, f: 1500, vol: 0.2 });
    },
    fireball() { noise({ dur: 0.25, f: 1400, f2: 300, vol: 0.16 }); },
    transform() {
      [60, 63, 67, 70, 72, 75, 79, 82, 84, 87, 91].forEach((m, i) => tone({ type: 'square', f: mf(m), dur: 0.18, at: i * 0.06, vol: 0.08 }));
      tone({ type: 'sawtooth', f: 80, f2: 400, dur: 0.8, vol: 0.1 });
      noise({ at: 0.6, dur: 0.6, f: 4000, f2: 300, vol: 0.3 });
    },
    // ---- 隐藏结局「献祭」用的音效 ----
    // 她在笼子里越来越亮：一个慢慢升高、带颤音的长音
    glow() {
      for (let k = 0; k < 10; k++) tone({ type: 'sine', f: mf(62 + k), dur: 0.32, at: k * 0.22, vol: 0.05 + k * 0.006 });
      tone({ type: 'triangle', f: 147, f2: 587, dur: 2.2, vol: 0.07 });
    },
    // 笼子碎掉：一声闷响 + 铁条叮叮当当
    shatter() {
      noise({ dur: 0.5, f: 6000, f2: 400, vol: 0.45 });
      tone({ type: 'sine', f: 120, f2: 40, dur: 0.3, vol: 0.4 });
      [96, 91, 99, 94, 88].forEach((m, i) => tone({ type: 'square', f: mf(m), dur: 0.12, at: 0.05 + i * 0.07, vol: 0.04 }));
    },
    // 天使出现：像圣歌一样的和弦慢慢响起（D 大调，带一点悲伤的九音）
    angel() {
      [62, 66, 69, 74, 76].forEach((m, i) => {
        tone({ type: 'sine', f: mf(m), dur: 2.4, at: 0.1 + i * 0.12, vol: 0.07 });
        tone({ type: 'triangle', f: mf(m + 12), dur: 1.8, at: 0.1 + i * 0.12, vol: 0.03 });
      });
      [86, 90, 93, 98].forEach((m, i) => tone({ type: 'triangle', f: mf(m), dur: 0.3, at: 0.5 + i * 0.1, vol: 0.05 }));
    },
    // 她飞过去：呼地一声
    whoosh() { noise({ dur: 0.7, f: 600, f2: 3000, filter: 'bandpass', vol: 0.35 }); },
    // 特殊道具失效：两个往下走的音
    fail() {
      tone({ type: 'triangle', f: mf(69), dur: 0.3, vol: 0.14 });
      tone({ type: 'triangle', f: mf(64), dur: 0.5, at: 0.28, vol: 0.14 });
    },
    // 护罩张开：往上走的琶音 + 嗡的一声
    shield() {
      [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => tone({ type: 'triangle', f: mf(m), dur: 0.25, at: i * 0.05, vol: 0.09 }));
      tone({ type: 'sine', f: 220, f2: 440, dur: 0.6, vol: 0.12 });
    },
    gear() {
      [72, 76, 79, 84].forEach((m, i) => tone({ f: mf(m), dur: 0.1, at: i * 0.07, vol: 0.11 }));
      tone({ type: 'triangle', f: mf(88), dur: 0.4, at: 0.28, vol: 0.14 });
    },
    chop() {
      noise({ dur: 0.09, f: 1800, f2: 300, vol: 0.5 });
      tone({ f: 150, f2: 70, dur: 0.1, vol: 0.18 });
    },
    // 木椅子放在地上：两条椅腿先后落地的「咚、咚」两声低沉的木头响
    chair() {
      [0, 0.09].forEach((at, i) => {
        tone({ type: 'sine', f: i ? 120 : 95, f2: i ? 70 : 55, dur: 0.14, at, vol: 0.45 });
        tone({ type: 'triangle', f: i ? 180 : 140, f2: 90, dur: 0.06, at, vol: 0.12 });
        noise({ dur: 0.06, f: 700, filter: 'lowpass', at, vol: 0.3 });
      });
    },
    thud() {
      noise({ dur: 0.6, f: 900, f2: 50, vol: 0.6 });
      tone({ type: 'sine', f: 90, f2: 30, dur: 0.5, vol: 0.5 });
    },
    ding(i = 0) {
      const m = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96, 98][i % 12];
      tone({ type: 'sine', f: mf(m), dur: 0.7, vol: 0.22 });
      tone({ type: 'triangle', f: mf(m + 12), dur: 0.25, vol: 0.06 });
    },
    sparkle() {
      [84, 88, 91, 96, 100, 103].forEach((m, i) => tone({ type: 'triangle', f: mf(m), dur: 0.2, at: i * 0.04, vol: 0.12 }));
    },
    pop() {
      noise({ dur: 0.12, f: 4000, f2: 500, vol: 0.4 });
      SFX.sparkle();
    },
  };

  A.play = (name, arg) => { if (A.ctx && SFX[name]) SFX[name](arg); };
  A.pluck = f => {
    tone({ type: 'triangle', f, dur: 0.3, vol: 0.35 });
    tone({ f: f * 2, dur: 0.08, vol: 0.04 });
  };

  // ---------- 背景乐（原创旋律），1 步 = 八分音符 ----------
  // love：冒险路上的小情歌（C - Am - F - G）；battle：打恶龙时的紧张小调（Am - F - G - E）
  const TUNES = {
    love: {
      bpm: 96,
      melody: [
        [76, 2], [79, 2], [84, 3], [83, 1], [81, 4], [76, 4], [77, 2], [81, 2], [84, 2], [81, 2], [79, 8],
        [76, 2], [79, 2], [84, 3], [86, 1], [88, 4], [84, 4], [81, 2], [84, 2], [83, 2], [81, 2], [79, 8],
        [81, 3], [79, 1], [77, 2], [81, 2], [79, 3], [77, 1], [76, 2], [74, 2], [76, 3], [74, 1], [76, 2], [79, 2], [81, 8],
        [81, 3], [83, 1], [84, 2], [81, 2], [83, 3], [84, 1], [86, 4], [88, 2], [86, 2], [84, 2], [79, 2], [84, 8],
      ],
      chords: 'CAFGCAFGFGEAFGCC',
    },
    battle: {
      bpm: 150,
      melody: [
        [69, 1], [69, 1], [72, 1], [69, 1], [76, 2], [74, 1], [72, 1], [77, 2], [76, 1], [74, 1], [72, 2], [69, 2],
        [79, 2], [77, 1], [76, 1], [74, 1], [76, 1], [77, 1], [79, 1], [68, 2], [71, 2], [76, 4],
        [69, 1], [72, 1], [76, 1], [81, 1], [79, 1], [76, 1], [72, 1], [76, 1], [77, 1], [81, 1], [84, 1], [81, 1], [77, 2], [76, 2],
        [74, 1], [79, 1], [83, 1], [86, 1], [84, 2], [83, 2], [83, 2], [80, 2], [76, 4],
      ],
      chords: 'AFGEAFGE',
      drive: true,
    },
    // mourn：隐藏结局他捧着花一个人走回家——A 小调（Am - F - C - G），柔和的长音旋律，没有鼓点
    mourn: {
      bpm: 72,
      melody: [
        [72, 2], [71, 2], [69, 4],
        [69, 2], [72, 2], [77, 3], [76, 1],
        [76, 4], [74, 2], [72, 2],
        [71, 6], [67, 2],
        [69, 2], [72, 2], [76, 4],
        [77, 3], [76, 1], [74, 2], [72, 2],
        [71, 4], [68, 2], [71, 2],
        [69, 8],
      ],
      chords: 'AFCGAFEA',
      soft: true,
    },
    // rush：她被恶龙抓走后一直到城堡前（家里、路上）——急促激昂的 A 小调（A - G - F - E 一路往下压，旋律往上冲）
    rush: {
      bpm: 168,
      melody: [
        [69, 1], [72, 1], [76, 1], [72, 1], [81, 2], [79, 1], [76, 1],
        [74, 1], [71, 1], [74, 1], [79, 1], [83, 2], [81, 1], [79, 1],
        [77, 2], [76, 1], [77, 1], [81, 2], [77, 2],
        [76, 2], [80, 2], [83, 4],
        [81, 1], [81, 1], [84, 2], [83, 1], [81, 1], [79, 2],
        [79, 1], [79, 1], [83, 2], [81, 1], [79, 1], [77, 2],
        [77, 1], [81, 1], [84, 1], [89, 1], [88, 2], [86, 2],
        [83, 2], [80, 2], [76, 4],
      ],
      chords: 'AGFEAGFE',
      drive: true,
    },
    // sorrow：隐藏结局（她献祭成天使）时的战斗曲——慢一点的 D 小调，旋律往下走，底下铺一层长音
    sorrow: {
      bpm: 126,
      melody: [
        [74, 3], [72, 1], [74, 2], [77, 2],
        [77, 3], [76, 1], [74, 4],
        [72, 2], [74, 2], [76, 2], [79, 2],
        [76, 6], [73, 2],
        [74, 2], [77, 2], [81, 3], [79, 1],
        [77, 2], [76, 2], [74, 4],
        [76, 2], [72, 2], [74, 2], [76, 2],
        [73, 4], [69, 4],
      ],
      chords: 'DbCMDbCM',
      drive: true,
      pad: true,
    },
  };
  // 每个和弦：[根音, 五音]（低音）和分解和弦用的三个音
  // D：D 小调；b：降 B 大调；M：A 大调（小调里的属和弦）
  const BASS = { C: [48, 55], A: [45, 52], F: [41, 48], G: [43, 50], E: [40, 47], D: [38, 45], b: [46, 53], M: [45, 52] };
  const ARP = { C: [60, 64, 67], A: [57, 60, 64], F: [57, 60, 65], G: [55, 59, 62], E: [56, 59, 64], D: [62, 65, 69], b: [58, 62, 65], M: [57, 61, 64] };
  for (const k in TUNES) {
    const tu = TUNES[k];
    tu.lead = [];
    let pos = 0;
    for (const [m, len] of tu.melody) { tu.lead[pos] = [m, len]; pos += len; }
    tu.steps = pos;
    tu.step = 60 / tu.bpm / 2;
  }
  let tune = TUNES.love, timer = null, nextT = 0, step = 0;

  function playStep(i, t) {
    const bus = A.bgmBus, ch = tune.chords[i >> 3], L = tune.lead[i], ST = tune.step;
    if (tune.soft) {
      // 柔和：正弦波旋律 + 轻轻的分解和弦 + 长低音，没有鼓点和方波
      if (i % 8 === 0) ARP[ch].forEach(m => tone({ t, type: 'sine', f: mf(m), dur: ST * 7.8, vol: 0.03, bus }));
      if (L) { tone({ t, type: 'sine', f: mf(L[0]), dur: ST * L[1] * 0.95, vol: 0.16, bus }); tone({ t, type: 'triangle', f: mf(L[0]), dur: ST * L[1] * 0.6, vol: 0.05, bus }); }
      if (i % 4 === 0) tone({ t, type: 'triangle', f: mf(BASS[ch][0]), dur: ST * 3.8, vol: 0.22, bus });
      tone({ t, type: 'sine', f: mf(ARP[ch][[0, 1, 2, 1][i % 4]] + 12), dur: ST * 1.6, vol: 0.035, bus });
      return;
    }
    if (tune.drive) {
      // 长音铺底：每个和弦开头按住三个音
      if (tune.pad && i % 8 === 0) ARP[ch].forEach(m => tone({ t, type: 'sine', f: mf(m), dur: ST * 7.6, vol: 0.04, bus }));
      if (L) tone({ t, f: mf(L[0]), dur: ST * L[1] * 0.8, vol: 0.09, bus });
      if (L && tune.pad) tone({ t, type: 'triangle', f: mf(L[0] - 12), dur: ST * L[1] * 0.85, vol: 0.08, bus });
      tone({ t, type: 'triangle', f: mf(BASS[ch][i % 2 ? 1 : 0]), dur: ST * 0.9, vol: 0.3, bus });
      noise({ t, dur: 0.02, f: 8000, filter: 'highpass', vol: i % 2 ? 0.05 : 0.1, bus });
      if (i % 4 === 0) tone({ t, type: 'sine', f: 150, f2: 40, dur: 0.12, vol: 0.45, bus });
      if (i % 8 === 4) noise({ t, dur: 0.1, f: 2500, vol: 0.18, bus });
      return;
    }
    if (L) {
      tone({ t, f: mf(L[0]), dur: ST * L[1] * 0.9, vol: 0.08, bus });
      tone({ t, type: 'triangle', f: mf(L[0]), dur: ST * L[1] * 0.9, vol: 0.12, bus });
    }
    if (i % 4 === 0) tone({ t, type: 'triangle', f: mf(BASS[ch][(i >> 2) % 2] + (ch === 'F' || ch === 'E' ? 12 : 0)), dur: ST * 3.4, vol: 0.28, bus });
    tone({ t, type: 'sine', f: mf(ARP[ch][[0, 1, 2, 1][i % 4]] + 12), dur: ST * 0.9, vol: 0.05, bus });   // 八音盒一样的分解和弦
    if (i % 2) noise({ t, dur: 0.02, f: 9000, filter: 'highpass', vol: 0.04, bus });
  }

  function schedule() {
    while (nextT < A.ctx.currentTime + 0.12) {
      playStep(step, nextT);
      nextT += tune.step;
      step = (step + 1) % tune.steps;
    }
  }

  // name：'love' | 'rush' | 'mourn' | 'battle' | 'sorrow'；正在放别的曲子时直接切换
  A.startBgm = (name = 'love') => {
    A.wantBgm = name;
    if (!A.ctx) return;
    if (A.bgmOn && tune === TUNES[name]) return;
    A.stopBgm();
    A.wantBgm = name;
    tune = TUNES[name];
    A.bgmOn = true;
    nextT = A.ctx.currentTime + 0.06;
    step = 0;
    timer = setInterval(schedule, 25);
    schedule();
  };
  A.stopBgm = () => {
    A.wantBgm = null;
    A.bgmOn = false;
    clearInterval(timer);
    timer = null;
  };

  // ---------- 音频文件 ----------
  const bufs = {};
  function load(url) {
    if (!bufs[url]) {
      bufs[url] = fetch(url)
        .then(r => r.arrayBuffer())
        .then(ab => new Promise((res, rej) => A.ctx.decodeAudioData(ab, res, rej)))
        .catch(e => { delete bufs[url]; console.warn('音频加载失败', url, e); });
    }
    return bufs[url];
  }
  A.preload = url => { if (A.ctx) load(url); };

  A.playFile = (url, vol = 1) => {
    if (!A.ctx) return;
    load(url).then(buf => {
      if (!buf) return;
      const s = A.ctx.createBufferSource(), g = A.ctx.createGain();
      s.buffer = buf;
      g.gain.value = vol;
      s.connect(g);
      g.connect(A.master);
      s.start();
    });
  };

  A.setMuted = m => {
    A.muted = m;
    if (A.ctx) A.master.gain.setValueAtTime(m ? 0 : VOL, A.ctx.currentTime);
  };

  // 切到后台时暂停声音
  document.addEventListener('visibilitychange', () => {
    if (!A.ctx) return;
    const p = document.hidden ? A.ctx.suspend() : A.ctx.resume();
    if (p && p.catch) p.catch(() => {});
    if (A.silentEl) { if (document.hidden) A.silentEl.pause(); else playSilent(); }
  });
})();
