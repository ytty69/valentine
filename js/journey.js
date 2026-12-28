/* 出门冒险：从家门口出发，穿过森林、沙漠，到达恶龙城堡
   - 底部左右箭头：按住走；点路上的东西：走过去互动（升级武器、加生命、特殊道具）
   - 走到城堡前：恶龙抓着她出现，对话后进入战斗
   场景画在一半分辨率的离屏画布上再放大 2 倍；角色、恶龙、文字画在原分辨率上 */
(function () {
  // ================= 文字都在这里，改这里就行 =================
  const TEXT = {
    start: '恶龙城堡在最东边',
    regions: ['~ 迷雾森林 ~', '~ 炎热沙漠 ~', '~ 恶龙城堡 ~'],
    // 武器升级：拿到时的说明（{lv} 会换成等级）
    weaponUp: ['', '', '【武器升级】弹弓 Lv{lv}\n射得更快了', '【武器升级】弹弓 Lv{lv}\n一次射三发'],
    feather: '发现一根发光的羽毛！',
    chest: '发现一个宝箱！',
    mushroom: '吃掉大蘑菇！\n【体力】生命 +10',
    sign: '路牌：\n→ 沙漠',
    cactus: '好扎！！',
    horns: '发现一个小恶魔发箍！\n【特殊道具】',
    // 城堡前的对话 [说话人, 名字颜色, 文字]
    castle: [
      ['她', '#ff4d6d', '老公！救我！'],
      ['我', '#4a78c8', '老婆，我这就来救你！'],
      ['恶龙', '#7a2a8a', '想救她？\n闯过我的城堡再说！'],
    ],
    // 通关后开车原路回家
    drive: {
      regions: ['~ 雾散啦 ~', '~ 炎热沙漠 ~'],
      boy: '坐稳啦！',
      girl: '出发！',
      end: '~ 情人节快乐 ♥ ~',
    },
    // 隐藏结局：他捧着她化成的花，哭着走回家，种在家门口
    walk: {
      start: '老婆，我们回家…',
      plant: '老婆，我们到家了',
      end: '~ 隐藏结局-永远爱你 ♥ ~',
    },
  };

  // ================= 布局（世界坐标，半分辨率像素） =================
  const WORLD = 740, SPEED = 38, FEET = 3;
  const YARD = 150;   // 家门口雪地院子的宽度
  const FOREST = 150, DESERT = 340, CASTLE = 600;   // 各区域开始的 x
  const CASTLE_X = 676, STOP_X = 664, TRIGGER_X = 640, DRAGON_X = 686;
  const SKIES = [['#7ec8f0', '#a4d8f4', '#cdeefa'], ['#f0a050', '#f6c07a', '#fbe0a8'], ['#2a1042', '#3e1858', '#5a2266']];
  const GROUND = [['#5aa84a', '#7cd06a', '#4a8a3a'], ['#e8c27a', '#f6dca0', '#d8a860'], ['#4a3a5a', '#6a5a7a', '#3a2a4a']];
  const FAR = [['#4f9a5a', '#7cc46a'], ['#e0a860', '#f0c888'], ['#241038', '#3a2050']];
  // 森林里的松树 [x, 宽, 高]、沙漠里的仙人掌 [x, 高]
  const PINES = [[164, 14, 26], [180, 12, 22], [196, 16, 30], [214, 12, 20], [232, 18, 36], [272, 14, 24], [292, 16, 32], [334, 12, 20]];
  const CACTI = [[372, 14], [452, 18], [498, 12], [560, 16], [590, 10]];

  // 当前位置属于哪块区域：0 森林 / 1 沙漠 / 2 城堡
  const region = wx => (wx < DESERT ? 0 : wx < CASTLE ? 1 : 2);
  // 区域交界处的颜色渐变（分 6 档，保持像素风的色阶）：pal[区域][i]
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mixCache = {};
  function tone(pal, i, wx) {
    const k1 = G.clamp((wx - DESERT + 40) / 80, 0, 1), k2 = G.clamp((wx - CASTLE + 30) / 60, 0, 1);
    const a = Math.round(k1 * 6) / 6, b = Math.round(k2 * 6) / 6, key = pal[0][i] + a + ',' + b;
    if (mixCache[key]) return mixCache[key];
    const c0 = hex(pal[0][i]), c1 = hex(pal[1][i]), c2 = hex(pal[2][i]);
    const c = c0.map((v, j) => { const m = v + (c1[j] - v) * a; return Math.round(m + (c2[j] - m) * b); });
    return (mixCache[key] = '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''));
  }

  function pine(w, h) {
    const c = G.makeCanvas(w, h), x = c.getContext('2d'), cx = w / 2, th = Math.max(2, Math.round(h * 0.12)), b = h - th;
    const col = ['#1f6e4a', '#2f9e5e', '#5cc47e'];
    G.rect(cx - 1, b, 2, th, '#5a3d2b', x);
    for (const [a, z, w0, w1] of [[0, 0.45, 0, 0.3], [0.25, 0.72, 0.12, 0.4], [0.5, 1, 0.18, 0.5]]) {
      const y0 = Math.round(a * b), y1 = Math.round(z * b);
      for (let y = y0; y < y1; y++) {
        const k = (y - y0) / Math.max(1, y1 - y0 - 1), hw = Math.max(1, Math.round((w0 + (w1 - w0) * k) * w));
        G.rect(cx - hw, y, hw * 2, 1, col[0], x);
        G.rect(cx - hw, y, hw * 2 - 1, 1, col[1], x);
        G.rect(cx - hw, y, Math.max(1, Math.round(hw * 0.5)), 1, col[2], x);
      }
    }
    return c;
  }
  function cactus(h) {
    const c = G.makeCanvas(11, h), x = c.getContext('2d'), R = (a, b, w, hh, col) => G.rect(a, b, w, hh, col, x);
    R(3, 0, 5, h, '#1f5a2a'); R(4, 0, 3, h, '#3a9a4a'); R(4, 1, 1, h - 2, '#6ac46a');
    R(0, Math.round(h * 0.35), 3, 2, '#1f5a2a'); R(0, Math.round(h * 0.35) - 4, 2, 5, '#3a9a4a');
    R(8, Math.round(h * 0.5), 3, 2, '#1f5a2a'); R(9, Math.round(h * 0.5) - 5, 2, 6, '#3a9a4a');
    R(5, 0, 1, 1, '#ff8fb3');   // 头上的小花
    return c;
  }

  G.Journey = function (opt = {}) {
    const DRIVE = !!opt.drive;   // 通关后开车回家（自动开，没有操作）
    const WALK = !!opt.walk;     // 隐藏结局：他捧着花一个人走回家
    const AUTO = DRIVE || WALK;
    const WALK_STOP = 118, PLANT_X = 102;   // 他停下的位置、种花的位置（院子里雪人右边的小花圃）
    const CAR_STOP = 114;        // 车停在花圃右边的空地上（不挡花圃）
    const HUG_X = 62;            // 好结局：两人在这里拥抱，最后画面以这里为中心
    const A = G.audio, ART = G.ART, P = ART.sprites(), UI = G.UI, GAME = G.GAME;
    const S = {
      t: 0, parts: [], floats: [], hops: {}, bubbles: {}, timers: [],
      boy: { x: 44, flip: false, target: null, pending: null, walking: false, stepT: 0 },
      hold: {}, region: -1, regionT: -9, cut: 0, cutDone: false, leaving: false, ouch: -99,
      car: { x: CASTLE_X - 26, moving: true }, endT: -1, hearts: [], heartT: 0,
    };
    const D = UI.dialogBox();
    const pines = {}, cacti = {};
    for (const [, w, h] of PINES) pines[w + 'x' + h] = pine(w, h);
    for (const [, h] of CACTI) cacti[h] = cactus(h);
    let wb = null;
    const dims = () => { const H2 = Math.ceil(G.H / 2); return { W2: G.W / 2, H2, gy: Math.round(H2 * 0.72) }; };
    const camOf = d => {
      if (AUTO) {
        // 车开在屏幕偏右，前面（左边）的路看得见；到家后镜头移到房子
        // 位置取整，人物和背景一起按整像素移动，不会一抖一抖
        let c = Math.round(S.car.x) - Math.round(d.W2 * 0.55);
        const endCam = WALK ? WALK_STOP + 9 - d.W2 : Math.round(HUG_X - d.W2 / 2);   // 到家后：门、雪人、花圃（和停好的车 / 他）都在画面里
        if (S.endT >= 0 && WALK && S.walkCam != null) c = S.walkCam;   // 隐藏结局：镜头跟着他走（在 update 里慢慢移）
        else if (S.endT >= 0) c += (endCam - c) * G.ease.inOut(Math.min(1, (S.t - S.endT) / 1.2));
        return Math.round(G.clamp(c, 0, WORLD - d.W2));
      }
      return G.clamp(S.cut ? WORLD - d.W2 : Math.round(S.boy.x) - Math.round(d.W2 / 3), 0, WORLD - d.W2);
    };

    const part = o => S.parts.push(Object.assign({ vx: 0, vy: 0, g: 0, s: 1 }, o));
    const later = (sec, fn) => S.timers.push({ at: S.t + sec, fn });
    const hop = (who, dur, h) => { S.hops[who] = { t0: S.t, dur, h }; };
    const hopY = who => {
      const h = S.hops[who];
      if (!h || S.t - h.t0 > h.dur) return 0;
      return -Math.round(Math.sin((S.t - h.t0) / h.dur * Math.PI) * h.h);
    };
    const say = (who, text, life = 1.8) => { S.bubbles[who] = { text, life }; };
    function sparkles(x, y, n, spread = 12) {
      for (let i = 0; i < n; i++) part({ x: x + G.rand(-spread, spread), y: y + G.rand(-spread, spread), vy: -8, life: G.rand(0.4, 0.9), c: G.pick(['#ffffff', '#ffd23f', '#fff6d0']) });
    }
    function weaponUp() {
      GAME.weapon = Math.min(3, GAME.weapon + 1);
      A.play('gear');
      hop('boy', 0.4, 8);
      sparkles(S.boy.x, dims().gy - 14, 16);
      say('boy', '武器 Lv' + GAME.weapon + '！');
      return TEXT.weaponUp[GAME.weapon].replace('{lv}', GAME.weapon);
    }

    // ---------- 路上可以点的东西 ----------
    // r: 点击区域（相对 gy），stand: 他走到哪里；up: 会提升装备的东西（头上闪金色星光）
    const ITEMS = [
      { id: 'feather', x: 170, r: [-8, -16, 16, 16], up: true, act() { D.open(TEXT.feather + '\n' + weaponUp()); } },
      { id: 'mushroom', x: 252, r: [-7, -12, 14, 12], up: true, act() { GAME.hpBonus += 10; A.play('gear'); hop('boy', 0.4, 8); say('boy', '生命 ' + G.maxHp() + '！'); D.open(TEXT.mushroom); } },
      { id: 'sign', x: 318, r: [-7, -20, 14, 20], act() { A.play('blip'); D.open(TEXT.sign); } },
      { id: 'chest', x: 420, r: [-9, -10, 18, 10], up: true, act() { G.flash = 0.3; D.open(TEXT.chest + '\n' + weaponUp()); } },
      { id: 'cactus', x: 452, r: [-6, -18, 12, 18], once: false, act() { S.ouch = S.t; A.play('hurt'); hop('boy', 0.3, 8); say('boy', TEXT.cactus, 1.2); } },
      { id: 'horns', x: 532, r: [-7, -8, 14, 9], up: true, act() { GAME.special = true; A.play('transform'); G.flash = 0.4; hop('boy', 0.4, 8); sparkles(532, dims().gy - 4, 20); D.open(TEXT.horns); } },
    ];
    const itemAt = (it, gy) => [it.x + it.r[0], gy + it.r[1], it.r[2], it.r[3]];
    const used = it => GAME.road.has(it.id);

    // 城堡前：停下 → 对话 → 进入战斗
    function startCutscene() {
      S.cut = 1;
      S.hold = {};
      S.boy.target = STOP_X; S.boy.pending = null;
      A.play('roar');
      G.shake = 3;
      later(1.2, () => {
        TEXT.castle.forEach(([name, col, text]) => D.open(text, name, col));
        D.onDone = () => {
          S.cutDone = true;
          A.play('roar');
          G.flash = 0.5;
          G.shake = 4;
          later(1.2, () => G.transition(() => G.Battle()));
        };
      });
    }

    if (DRIVE) {
      A.startBgm('love');
      S.region = 2; S.regionT = 0.3;
      later(0.8, () => say('girl', TEXT.drive.girl, 1.4));
      later(2.6, () => say('boy', TEXT.drive.boy));
    } else if (WALK) {
      A.startBgm('mourn');   // 回家的路上：悲伤舒缓的曲子
      S.region = 2; S.regionT = -9;
      later(1.2, () => say('boy', TEXT.walk.start, 2.4));
    } else { A.startBgm('rush'); later(0.5, () => D.open(TEXT.start)); }   // 去城堡的路上：接着放急促的曲子

    // ---------- 开车回家 ----------
    function driveUpdate(dt) {
      const c = S.car, gy = dims().gy;
      const STOP = WALK ? WALK_STOP : CAR_STOP;
      if (S.endT < 0) {
        const dist = c.x - STOP, v = WALK ? Math.min(40, Math.max(6, dist * 2)) : dist > 50 ? 48 : Math.max(5, dist * 0.95);
        c.x = Math.max(STOP, c.x - v * dt);
        if (WALK) {
          if ((S.boy.stepT -= dt) <= 0) { S.boy.stepT = 0.36; A.play('step'); }
          if (c.x <= STOP + 0.01) { S.endT = S.t; c.moving = false; }
          return;
        }
        // 车尾飘出小爱心
        if ((S.heartT -= dt) <= 0) { S.heartT = 0.2; S.hearts.push({ x: c.x + 32, y: gy - 8, vx: G.rand(6, 16), vy: G.rand(-14, -6), life: 1.2 }); }
        const r = c.x < FOREST ? -1 : c.x < DESERT ? 0 : c.x < CASTLE ? 1 : 2;
        if (r !== S.region) { S.region = r; S.regionT = S.t; }
        if (c.x <= CAR_STOP + 0.01) { S.endT = S.t; c.moving = false; A.play('coin'); }
      } else if (WALK) {
        // 跪下挖土 → 种花 → 站起来 → 花发光
        const e = S.t - S.endT;
        if (e > 0.4 && e < 1.6 && Math.random() < dt * 14) { part({ x: PLANT_X + G.rand(-3, 3), y: gy + 2, vx: G.rand(-12, 12), vy: G.rand(-26, -10), g: 80, life: 0.6, c: G.pick(['#8a5a3c', '#6e4630', '#5a3d2b']) }); if (Math.random() < 0.3) A.play('step'); }
        if (e > 0.6 && !S.dogOut) { S.dogOut = true; A.play('woof'); }
        if (e > 1.6 && !S.planted) { S.planted = true; A.play('pop'); }
        if (e > 3 && !S.glowed) { S.glowed = true; A.play('sparkle'); }
        if (e > 3.2 && !S.saidPlant) { S.saidPlant = true; say('boy', TEXT.walk.plant, 2.8); }
        // 他走回屋、搬椅子出来的时候有脚步声
        const w = walkerAt(e), d0 = dims();
        // 镜头：他在门口时能看到门，坐下后他在画面偏右但不贴边
        const tgt = G.clamp(Math.round((w.x ?? DOOR_X) - d0.W2 * 0.6), 24, CHAIR_X + 24 - d0.W2);
        if (S.walkCam == null) S.walkCam = G.clamp(Math.round(S.car.x) - Math.round(d0.W2 * 0.55), 0, WORLD - d0.W2);
        S.walkCam += (tgt - S.walkCam) * Math.min(1, dt * 1.5);
        if (w.walk && (S.boy.stepT -= dt) <= 0) { S.boy.stepT = 0.36; A.play('step'); }
        if (e > WT.chairDown && !S.chairDown) { S.chairDown = true; A.play('thud'); }
        if (e > 3 && Math.random() < dt * 3) S.hearts.push({ x: PLANT_X + G.rand(-3, 3), y: gy - 10, vx: G.rand(-4, 4), vy: G.rand(-14, -8), life: 2 });
      } else {
        const e = S.t - S.endT;
        if (e > 0.3 && !S.jumped) { S.jumped = true; A.play('jump'); }
        if (e > 2.1 && !S.hugged) { S.hugged = true; A.play('love'); }
        if (e > 1.8 && (S.woofT = (S.woofT ?? 0) - dt) <= 0) { S.woofT = 1.6 + Math.random(); A.play('woof'); }   // 小狗跑出来，时不时汪一声
        if (e > 2.1 && Math.random() < dt * 5) S.hearts.push({ x: HUG_X + G.rand(-6, 6), y: gy - 22, vx: G.rand(-8, 8), vy: G.rand(-22, -12), life: 1.8 });
      }
      for (const h of S.hearts) { h.x += h.vx * dt; h.y += h.vy * dt; h.life -= dt; }
      S.hearts = S.hearts.filter(h => h.life > 0);
    }
    function drawWalk(d, cam) {
      const { gy } = d, feet = (gy + FEET) * 2, c = S.car, bx = (Math.round(c.x) - cam) * 2, e = S.endT < 0 ? -1 : S.t - S.endT;
      const px = Math.round((PLANT_X - cam) * 2);
      // 种下的花：一小堆土 + 玫瑰，种好后一闪一闪地发光
      if (S.planted) {
        if (e > 3) { const r = 9 + Math.sin(G.t * 3) * 2; G.circle(px, feet - 14, r, 'rgba(255,209,220,0.25)'); G.circle(px, feet - 14, r * 0.6, 'rgba(255,255,255,0.22)'); }
        G.rect(px - 6, feet - 2, 12, 3, '#6e4630'); G.rect(px - 4, feet - 3, 8, 1, '#8a5a3c');
        ART.rose(px, feet - 2, 2);
      } else if (e > 0.4) G.rect(px - 5, feet - 2, 10, 2, '#6e4630');   // 挖开的小坑
      const sx = x => Math.round((x - cam) * 2);
      const w = e < 0 ? null : walkerAt(e), dg = e < 0 ? null : dogWalk(e);
      // 他
      let hx = bx;
      const chairDown = e > WT.chairDown, sit = w && w.sit;
      if (chairDown) drawChair(sx(CHAIR_X), feet, 'back');   // 椅背和后腿在他后面
      if (!w || !w.hidden) {
        if (w) hx = sx(w.x);
        const kneel = e > 0.3 && e < 2.4, crying = e < 3.4;
        if (sit) drawSitting(sx(CHAIR_X), feet);   // 侧身朝左，面朝花圃坐着
        else ART.drawHero(P.boy, hx, feet + (kneel ? 5 : 0), { flip: w ? w.flip : true, walk: w ? w.walk : c.moving, rose: !S.planted, tears: crying, ang: kneel ? -0.12 : 0 });
        if (w && w.carry) { const cx = hx + (w.flip ? -18 : 18); drawChair(cx, feet - 3, 'back'); drawChair(cx, feet - 3, 'front'); }   // 搬着椅子
      }
      if (chairDown) drawChair(sx(CHAIR_X), feet, 'front');   // 椅面和前腿
      // 小狗（和之前一样的小柴犬，走路时一蹦一蹦）
      if (dg) G.draw(ART.dog(), sx(dg.x) - 9, feet - 17 + dg.dy, 1, dg.flip);
      const bx2 = hx;
      for (const h of S.hearts) {
        if (h.life < 0.2 && Math.floor(G.t * 20) % 2) continue;
        G.draw(G.SPR.heartS, Math.round((h.x - cam) * 2) - 2, Math.round(h.y * 2) - 2);
      }
      if (S.bubbles.boy) UI.bubble(S.bubbles.boy.text, bx2, feet - 44);
      if (e > WT.end) {
        const a = Math.min(1, (e - WT.end) / 1.2);
        G.ctx.globalAlpha = a;
        G.text(TEXT.walk.end, G.W / 2, Math.round(G.H * 0.28), { color: '#ffffff', align: 'center', shadow: '#ff4d6d' });
        G.ctx.globalAlpha = 1;
      }
    }
    // ---------- 隐藏结局的最后一段：e 是他走到花圃后过了几秒 ----------
    // 种花 → 走回屋里（小狗跟到门口，没进去，在门口打转）→ 2 秒后他搬着椅子出来 → 放在花圃右边 → 面对花圃坐下，小狗坐在他脚边
    const DOOR_X = 44, CHAIR_X = 120, DOG_SAD_X = 108, DOG_SIT_X = 108;
    const WT = { leave: 6.0, atDoor: 8.6, inside: 8.8, out: 10.8, carryTo: 13.6, chairDown: 13.9, sit: 14.3, end: 15.5 };
    const lerp = (a, b, k) => a + (b - a) * G.clamp(k, 0, 1);
    function walkerAt(e) {
      if (e < WT.leave) return { x: WALK_STOP, flip: true, walk: false };
      if (e < WT.atDoor) return { x: lerp(WALK_STOP, DOOR_X, (e - WT.leave) / (WT.atDoor - WT.leave)), flip: true, walk: true };
      if (e < WT.inside) return { x: DOOR_X, flip: true, walk: false };
      if (e < WT.out) return { hidden: true, x: DOOR_X };
      if (e < WT.carryTo) return { x: lerp(DOOR_X, CHAIR_X + 6, (e - WT.out) / (WT.carryTo - WT.out)), flip: false, walk: true, carry: true };
      if (e < WT.chairDown) return { x: CHAIR_X + 6, flip: true, walk: false, carry: true };
      if (e < WT.sit) return { x: CHAIR_X + 6, flip: true, walk: false };
      return { x: CHAIR_X, flip: true, walk: false, sit: true };
    }
    function dogWalk(e) {
      if (e < 0.6) return null;
      const hop = -Math.round(Math.abs(Math.sin(e * 12)) * 2);
      if (e < 2.4) return { x: lerp(DOOR_X, DOG_SAD_X, (e - 0.6) / 1.8), dy: hop, flip: true };            // 跑出来到他旁边
      if (e < WT.leave + 0.3) return { x: DOG_SAD_X, dy: 0, flip: true };   // 在他旁边，低着头                                   // 低着头失落地站着
      if (e < WT.atDoor + 0.3) return { x: lerp(DOG_SAD_X, DOOR_X + 9, (e - WT.leave - 0.3) / (WT.atDoor - WT.leave)), dy: hop, flip: false };   // 跟着他走到门口
      if (e < WT.out + 0.2) {                                                                                 // 没进去，在门口打转
        const a = (e - WT.atDoor - 0.3) * 4, s = Math.sin(a);
        return { x: DOOR_X + 9 + Math.cos(a) * 5 - 5, dy: Math.round(s * 2) + hop, flip: s > 0 };
      }
      if (e < WT.carryTo + 0.4) return { x: lerp(DOOR_X + 4, DOG_SIT_X, (e - WT.out - 0.2) / (WT.carryTo - WT.out + 0.2)), dy: hop, flip: true };   // 跟着他过去
      return { x: DOG_SIT_X, dy: 0, flip: false, sit: e > WT.sit };                                           // 坐在他脚边，和他一起望着花
    }
    // 木椅子（原分辨率，侧面看，朝左：椅背在右边）。part：'back' 椅背和后腿 / 'front' 椅面和前腿
    const SEAT = 15;   // 椅面离地高度
    function drawChair(cx, g, part) {
      const K = '#3a2418', W = '#a06a46', L = '#c08a5a', H = '#d8a878', D = '#7a4a30', st = g - SEAT;
      if (part === 'back') {
        G.rect(cx + 6, g - 38, 6, 38, K); G.rect(cx + 7, g - 37, 4, 37, W); G.rect(cx + 7, g - 37, 1, 37, H);        // 后腿连着椅背
        G.rect(cx + 4, g - 39, 9, 4, K); G.rect(cx + 5, g - 38, 7, 2, L);                                             // 椅背顶
        G.rect(cx + 5, g - 30, 3, 2, K); G.rect(cx + 5, g - 23, 3, 2, K);                                             // 椅背横档的截面
      } else {
        G.rect(cx - 11, st - 1, 22, 6, K); G.rect(cx - 10, st, 20, 4, L); G.rect(cx - 10, st, 20, 1, H);             // 厚椅面
        G.rect(cx - 10, st + 4, 6, SEAT - 4, K); G.rect(cx - 9, st + 5, 4, SEAT - 5, D);                              // 前腿
        G.rect(cx - 4, st + 9, 12, 2, K);                                                                             // 腿之间的横撑
      }
    }
    // 他侧身坐在椅子上：上半身用侧面图（去掉腿），大腿平放在椅面上，小腿垂下来
    function drawSitting(cx, g) {
      const img = P.boySide, st = g - SEAT, hipX = cx + 2;
      if (img && img.complete && img.naturalWidth) G.ctx.drawImage(img, 0, 0, 32, 34, hipX - 16, st - 34, 32, 34);
      const PANT = '#2f2f41', PK = '#1b1a26';
      G.rect(hipX - 11, st - 6, 12, 6, PK); G.rect(hipX - 10, st - 5, 11, 4, PANT);   // 大腿
      G.rect(hipX - 12, st - 5, 6, SEAT + 3, PK); G.rect(hipX - 11, st - 4, 4, SEAT + 1, PANT);   // 小腿
      G.rect(hipX - 15, g - 3, 8, 3, PK); G.rect(hipX - 14, g - 2, 6, 1, '#424257');   // 鞋
    }
    // 小狗的位置：e 是到家后过了几秒。1.8~2.2 秒从门口（x 43）跑到左边，之后绕着两人（中心 HUG_X，半径 18）转圈
    function dogAt(e) {
      if (e < 1.8 || !ART.dog) return null;
      const hopDy = -Math.round(Math.abs(Math.sin(e * 14)) * 2);
      if (e < 2.2) return { x: 43 - (e - 1.8) / 0.4 * 1, dy: hopDy, flip: false, front: true };
      const a = Math.PI + (e - 2.2) * 3.4, s = Math.sin(a);
      return { x: HUG_X + 18 * Math.cos(a), dy: Math.round(s * 4) + hopDy, flip: s < 0, front: s > 0 };
    }
    function drawDrive(d, cam) {
      const { gy } = d, feet = (gy + FEET) * 2, c = S.car, fx = (Math.round(c.x) - cam) * 2, e = S.endT < 0 ? -1 : S.t - S.endT;
      const seatB = fx + 21, seatG = fx + 46, out = e >= 0.3, k = out ? Math.min(1, (e - 0.3) / 0.5) : 0;
      ART.drawCar(fx, feet, G.t, c.moving, out ? null : dy => {
        ART.drawHero(P.girl, seatG, feet - 6 + dy, { flip: true, flowers: GAME.flowers });
        ART.drawHero(P.boy, seatB, feet - 6 + dy, { flip: true, shades: GAME.shades });
      });
      let bx = seatB, gx = seatG, hy = feet - 6;
      // 小狗：门开了从家里跑出来，绕着抱在一起的两个人转圈
      const dog = dogAt(e), drawDog = () => {
        if (!dog) return;
        G.draw(ART.dog(), Math.round((dog.x - cam) * 2) - 9, feet - 17 + dog.dy, 1, dog.flip);
      };
      if (dog && !dog.front) drawDog();
      if (out) {
        // 跳下车 → 一起走到家门口 → 抱在一起
        const sb = (HUG_X - 6 - cam) * 2, sg = (HUG_X + 6 - cam) * 2, lb = seatB - 14, lg = seatG - 14;
        const arc = Math.sin(k * Math.PI) * 18, w = G.ease.inOut(G.clamp((e - 0.8) / 1.2, 0, 1)), walking = e > 0.8 && e < 2.0;
        const lean = e > 2.1 ? Math.min(1, (e - 2.1) / 0.3) : 0;
        bx = Math.round(seatB + (lb - seatB) * k + (sb - lb) * w); gx = Math.round(seatG + (lg - seatG) * k + (sg - lg) * w); hy = feet - 6 * (1 - k) - arc;
        ART.drawHero(P.boy, bx + lean * 3, hy, { flip: e < 2.05, walk: walking, shades: GAME.shades, ang: 0.14 * lean });
        ART.drawHero(P.girl, gx - lean * 3, hy, { flip: true, walk: walking, flowers: GAME.flowers, ang: -0.14 * lean });
      }
      if (dog && dog.front) drawDog();
      for (const h of S.hearts) {
        if (h.life < 0.2 && Math.floor(G.t * 20) % 2) continue;
        G.draw(G.SPR.heartS, Math.round((h.x - cam) * 2) - 2, Math.round(h.y * 2) - 2);
      }
      if (S.bubbles.boy) UI.bubble(S.bubbles.boy.text, bx, hy - 44);
      if (S.bubbles.girl) UI.bubble(S.bubbles.girl.text, gx + 6, hy - 44);
      // 区域名
      const rt = S.t - S.regionT;
      if (rt > 0 && rt < 2.4 && e < 0 && TEXT.drive.regions[S.region]) {
        const txt = TEXT.drive.regions[S.region];
        const col = ['#2f8a55', '#c07020', '#b388ff'][S.region] || '#ff4d6d';
        G.text(txt, G.W / 2, Math.round(G.H * 0.3), { color: '#ffffff', align: 'center', shadow: col });
      }
      // 结尾：HAPPY VALENTINE'S
      if (e > 2.4) {
        const drop = (t0, ty) => Math.round(-40 + (ty + 40) * G.ease.outBounce(G.clamp((e - t0) / 0.8, 0, 1)));
        ART.logo('HAPPY', drop(2.4, 44), '#ff4d6d', 3, '#ffb3c6');
        ART.logo("VALENTINE'S", drop(2.65, 74), '#ffffff', 2, '#ffd1dc');
        if (e > 3.6) G.text(TEXT.drive.end, G.W / 2, 100, { color: '#ff4d6d', align: 'center', shadow: '#ffffff' });
      }
    }

    // ---------- 迷雾森林的雾：进森林后越往里越浓，快到沙漠时散开 ----------
    const fogAt = wx => {
      if (AUTO) return 0;   // 回家时雾已经散了
      const a = G.clamp((wx - FOREST - 10) / (DESERT - FOREST - 70), 0, 1), b = G.clamp((DESERT + 6 - wx) / 36, 0, 1);
      return Math.min(a * a * (3 - 2 * a), b);
    };
    const q = v => Math.round(v * 6) / 6;   // 透明度分几档，保持像素风
    // 背景层：整片泛白 + 贴地的一层厚雾 + 飘动的雾团（画在半分辨率缓冲上，在人物后面）
    function drawFogBack(cam, d) {
      const { W2, H2, gy } = d;
      for (let i = 0; i < W2; i += 2) {
        const wx = i + cam, f = fogAt(wx);
        if (f < 0.03) continue;
        G.ctx.fillStyle = `rgba(226,232,238,${q(f) * 0.55})`;
        G.ctx.fillRect(i, 0, 2, H2);
        const top = Math.round(gy - 14 - f * 18 + Math.sin((wx + G.t * 8) * 0.07) * 3 + Math.sin((wx - G.t * 5) * 0.19) * 2);
        G.ctx.fillStyle = `rgba(240,244,248,${q(f) * 0.6})`;
        G.ctx.fillRect(i, top, 2, gy + 4 - top);
      }
      // 雾团：慢慢往右飘
      G.ctx.fillStyle = 'rgba(248,250,252,0.35)';
      for (let k = 0; k < 9; k++) {
        const wx = FOREST + 20 + ((k * 47 + G.t * (4 + (k % 3) * 2)) % (DESERT - FOREST)), f = fogAt(wx);
        if (f < 0.2) continue;
        const x = Math.round(wx - cam), y = Math.round(gy - 20 - (k % 4) * 9 + Math.sin(G.t * 0.7 + k) * 2), w = 14 + (k % 3) * 6;
        if (x < -w || x > W2 + w) continue;
        G.ctx.globalAlpha = q(f);
        G.ctx.fillRect(x - (w >> 1), y, w, 2);
        G.ctx.fillRect(x - (w >> 1) + 3, y - 2, w - 6, 2);
        G.ctx.fillRect(x - (w >> 1) + 2, y + 2, w - 4, 1);
        G.ctx.globalAlpha = 1;
      }
    }
    // 前景层：贴地的一缕薄雾从他脚边飘过（原分辨率、比较淡，不挡人）
    function drawFogFront(cam, d) {
      const { W2, gy } = d;
      for (let i = 0; i < W2; i += 2) {
        const wx = i + cam, f = fogAt(wx);
        if (f < 0.1) continue;
        const top = Math.round(gy - 6 + Math.sin((wx - G.t * 10) * 0.09) * 3);
        G.ctx.fillStyle = `rgba(244,247,250,${q(f) * 0.32})`;
        G.ctx.fillRect(i * 2, top * 2, 4, (gy + 6 - top) * 2);
      }
    }

    // ---------- 画场景 ----------
    function drawBg(cam, d) {
      const { W2, H2, gy } = d;
      for (let i = 0; i < W2; i += 2) {
        const wx = i + cam;
        // 天空：三段色带
        for (let j = 0; j < 3; j++) {
          const y0 = Math.round(gy * j / 3), y1 = Math.round(gy * (j + 1) / 3);
          G.rect(i, y0, 2, y1 - y0, tone(SKIES, j, wx));
        }
        // 远处：森林是绿色小山、沙漠是沙丘、城堡是黑色的山崖
        const fx = i + cam * 0.4, h = Math.round(16 + Math.sin(fx * 0.06) * 6 + Math.sin(fx * 0.17) * (region(wx) === 2 ? 6 : 2));
        G.rect(i, gy - h, 2, h, tone(FAR, 0, wx));
        G.rect(i, gy - h, 2, 1, tone(FAR, 1, wx));
        // 地面
        G.rect(i, gy, 2, H2 - gy, tone(GROUND, 0, wx));
        G.rect(i, gy, 2, 1, tone(GROUND, 1, wx));
        if ((wx >> 1) % 7 === 0) G.rect(i, gy + 4 + (wx % 9), 2, 1, tone(GROUND, 2, wx));
      }
      // 太阳 / 月亮：跟着当前所在的区域
      const rc = region(cam + W2 / 2);
      if (rc === 0) { G.circle(W2 - 16, 20, 6, '#fff3b0'); G.circle(W2 - 16, 20, 4, '#ffe066'); }
      else if (rc === 1) { G.circle(W2 - 18, 22, 9, '#fff0c0'); G.circle(W2 - 18, 22, 7, '#ffd060'); }
      else { G.circle(W2 - 16, 18, 6, '#f0e0ff'); G.circle(W2 - 14, 16, 5, SKIES[2][0]); }
      // 沙漠远处的金字塔
      const px = 470 - cam * 0.6 - (470 - 470 * 0.6);
      if (px > -40 && px < W2 + 40) {
        for (let j = 0; j < 22; j++) G.rect(px - j, gy - 22 + j, j * 2 + 1, 1, j % 4 ? '#d89850' : '#c08040');
      }
    }

    function drawCastle(cam, gy) {
      const x = CASTLE_X - cam, flick = Math.floor(G.t * 6) % 3;
      if (x > G.W / 2 + 20 || x < -90) return;
      const stone = (a, b, w, h) => {
        G.rect(a, b, w, h, '#6a5a7a');
        for (let yy = b + 3, r = 0; yy < b + h; yy += 4, r++) {
          G.rect(a, yy, w, 1, '#5a4a6a');
          for (let xx = a + (r % 2) * 3; xx < a + w; xx += 6) G.rect(xx, yy - 3, 1, 3, '#5a4a6a');
        }
      };
      stone(x, gy - 36, 64, 36);
      for (let i = 0; i < 64; i += 6) G.rect(x + i, gy - 40, 4, 4, '#6a5a7a');
      // 城门
      G.rect(x + 23, gy - 20, 18, 20, '#3a2a4a');
      G.circle(x + 32, gy - 20, 9, '#3a2a4a');
      G.rect(x + 25, gy - 18, 14, 18, '#1a0a1e');
      G.circle(x + 32, gy - 19, 7, '#1a0a1e');
      for (let i = 0; i < 14; i += 3) G.rect(x + 25 + i, gy - 24, 1, 24, '#4a3a4a');
      // 两座塔：左边的塔是平顶（她站在上面），右边的塔有尖顶和小旗
      for (const tx of [x - 6, x + 54]) {
        stone(tx, gy - 54, 16, 54);
        G.rect(tx + 6, gy - 44, 4, 6, '#1a0a1e');
        G.rect(tx + 7, gy - 43, 2, 4, flick ? '#ff5a36' : '#ffb347');
        if (tx === x - 6) { for (let i = 0; i < 16; i += 5) G.rect(tx + i, gy - 57, 3, 3, '#6a5a7a'); continue; }
        for (let j = 0; j < 14; j++) G.rect(tx + 8 - Math.round(j * 0.6) - 1, gy - 68 + j, Math.round(j * 1.2) + 2, 1, j % 3 ? '#3e1858' : '#2a1042');
        G.rect(tx + 8, gy - 74, 1, 6, '#3a2a2a');
        const wv = Math.floor(G.t * 4) % 2;
        G.rect(tx + 9, gy - 74, 5, 2, '#e23b4b');
        G.rect(tx + 9 + 5, gy - 73 + wv, 1, 1, '#e23b4b');
      }
      for (const [wx, wy] of [[12, -28], [48, -28]]) {
        G.rect(x + wx, gy + wy, 3, 5, '#1a0a1e');
        G.rect(x + wx + 1, gy + wy + 1, 1, 3, flick === 1 ? '#ffb347' : '#ff5a36');
      }
    }

    function drawProps(cam, gy) {
      const X = x => x - cam, vis = x => X(x) > -30 && X(x) < G.W / 2 + 30;
      for (const [x, w, h] of PINES) if (vis(x)) G.draw(pines[w + 'x' + h], X(x) - w / 2, gy - h);
      for (const [x, h] of CACTI) if (vis(x)) G.draw(cacti[h], X(x) - 5, gy - h);
      // 森林地上的小蘑菇、石头
      for (const x of [170, 186, 240, 300]) if (vis(x)) { G.rect(X(x), gy - 3, 3, 2, '#e23b4b'); G.rect(X(x) + 1, gy - 3, 1, 1, '#ffffff'); G.rect(X(x) + 1, gy - 1, 1, 1, '#f3e6c8'); }
      const blink = Math.floor(G.t * 3) % 2;
      for (const it of ITEMS) {
        if (!vis(it.x)) continue;
        const x = X(it.x), taken = used(it) && it.once !== false;
        if (it.id === 'feather') {
          G.rect(x - 6, gy - 7, 12, 7, '#8a5a3c'); G.rect(x - 6, gy - 8, 12, 2, '#c8a070'); G.rect(x - 3, gy - 8, 6, 1, '#a07850');
          if (!taken) {
            G.rect(x, gy - 16, 1, 8, '#ffffff'); G.rect(x - 1, gy - 15, 1, 5, '#a8e4fa'); G.rect(x + 1, gy - 14, 1, 4, '#a8e4fa');
            if (blink) G.rect(x - 2, gy - 17, 1, 1, '#fff6d0');
          }
        } else if (it.id === 'mushroom' && !taken) {
          G.rect(x - 2, gy - 6, 4, 6, '#f3e6c8');
          G.rect(x - 6, gy - 11, 12, 5, '#e23b4b'); G.rect(x - 4, gy - 12, 8, 1, '#e23b4b');
          G.rect(x - 3, gy - 10, 2, 2, '#ffffff'); G.rect(x + 2, gy - 9, 2, 1, '#ffffff');
          if (blink) G.rect(x - 7, gy - 13, 1, 1, '#fff6d0');
        } else if (it.id === 'sign') {
          G.rect(x, gy - 18, 2, 18, '#6e4630');
          G.rect(x - 6, gy - 18, 14, 5, '#c08a5a'); G.rect(x - 6, gy - 18, 14, 1, '#d8a878');
          G.rect(x + 7, gy - 17, 2, 3, '#c08a5a');
          G.rect(x - 4, gy - 16, 8, 1, '#6e4630');
        } else if (it.id === 'chest') {
          G.rect(x - 8, gy - 7, 16, 7, '#5a3826'); G.rect(x - 7, gy - 6, 14, 6, taken ? '#6e4630' : '#a06a46');
          G.rect(x - 8, gy - 4, 16, 1, '#ffd23f'); G.rect(x - 1, gy - 6, 2, 3, '#ffd23f');
          if (taken) { G.rect(x - 8, gy - 11, 16, 4, '#5a3826'); G.rect(x - 7, gy - 10, 14, 2, '#a06a46'); }
          for (let i = -10; i <= 10; i += 3) G.rect(x + i, gy - 1, 2, 1, '#f6dca0');   // 盖在上面的沙子
        } else if (it.id === 'horns' && !taken) {
          // 半埋在沙子里的小恶魔发箍：露出两只小角，一闪一闪
          G.rect(x - 4, gy - 4, 2, 4, '#3a3040'); G.rect(x + 2, gy - 4, 2, 4, '#3a3040');
          G.rect(x - 4, gy - 5, 1, 1, '#3a3040'); G.rect(x + 3, gy - 5, 1, 1, '#3a3040');
          G.rect(x - 5, gy - 1, 10, 1, '#f6dca0');
          if (Math.floor(G.t * 4) % 3 === 0) { G.rect(x - 1, gy - 9, 1, 5, '#ffffff'); G.rect(x - 3, gy - 7, 5, 1, '#ffffff'); }
        }
      }
    }

    const scene = {
      update(dt) {
        S.t += dt;
        const d = dims(), b = S.boy;
        S.timers = S.timers.filter(tm => (tm.at <= S.t ? (tm.fn(), false) : true));
        D.update(dt);
        if (AUTO) driveUpdate(dt);
        else {
        const holds = Object.values(S.hold);
        const dir = holds.includes('L') ? -1 : holds.includes('R') ? 1 : 0;
        const x0 = b.x;
        if (D.cur && !S.cut) { /* 看对话 */ }
        else if (dir && !S.cut) {
          b.target = null; b.pending = null;
          b.x += dir * SPEED * dt;
          b.flip = dir < 0;
        } else if (b.target !== null) {
          const dx = b.target - b.x;
          if (Math.abs(dx) <= 1) {
            b.x = b.target;
            const it = b.pending;
            b.target = null; b.pending = null;
            if (it) { GAME.road.add(it.id); it.act(); }
            if (S.cut) b.flip = false;
          } else {
            b.x += Math.sign(dx) * Math.min(Math.abs(dx), SPEED * dt);
            b.flip = dx < 0;
          }
        }
        b.x = G.clamp(b.x, 30, S.cut ? STOP_X : TRIGGER_X + 1);
        b.walking = Math.abs(b.x - x0) > 0.01;
        if (b.walking && (b.stepT -= dt) <= 0) { b.stepT = 0.3; A.play('step'); }
        if (!S.cut && b.x >= TRIGGER_X) startCutscene();
        // 进入新区域：屏幕中间飘出区域名
        const r = b.x < FOREST ? -1 : b.x < DESERT ? 0 : b.x < CASTLE ? 1 : 2;
        if (r !== S.region) { S.region = r; if (r >= 0) S.regionT = S.t; }
        }

        for (const p of S.parts) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
        S.parts = S.parts.filter(p => p.life > 0);
        for (const k in S.bubbles) if ((S.bubbles[k].life -= dt) <= 0) delete S.bubbles[k];
      },

      draw(ctx) {
        const d = dims(), { gy, W2, H2 } = d, cam = camOf(d), b = S.boy;
        if (!wb || wb.width !== W2 || wb.height !== H2) wb = G.makeCanvas(W2, H2);
        const main = G.ctx;
        G.ctx = wb.getContext('2d');
        G.ctx.imageSmoothingEnabled = false;
        drawBg(cam, d);
        // 家（小木屋）在最左边，门口就是出发点
        // 家的那一段还是雪地
        if (cam < YARD + 12) {
          G.rect(-cam, gy, YARD, H2 - gy, '#f3e8f3');
          G.rect(-cam, gy, YARD, 1, '#ffffff');
          for (let i = YARD; i < YARD + 10; i += 2) if (i % 4) G.rect(i - cam, gy, 2, 1, '#ffffff');
          const de = S.endT >= 0 ? S.t - S.endT : -1;
          ART.drawHouse(cam, gy, (DRIVE && de > 1.6 && de < 2.7) || (WALK && ((de > 0.3 && de < 1.4) || (de > WT.atDoor - 0.2 && de < WT.inside + 0.4) || (de > WT.out - 0.3 && de < WT.out + 0.5))), WALK);   // 结局：门开一下，小狗跑出来；隐藏结局里雪人化了一半
          // 院子里的小花圃：一块土 + 白色小围栏
          const fx = 92 - cam;
          G.rect(fx, gy + 1, 21, 3, '#6e4630'); G.rect(fx, gy + 1, 21, 1, '#8a5a3c');
          G.rect(fx - 1, gy - 2, 23, 1, '#ffffff');
          for (let i = 0; i <= 20; i += 4) { G.rect(fx + i - 1, gy - 4, 2, 7, '#ffffff'); G.rect(fx + i - 1, gy + 2, 2, 1, '#d8c8d8'); }
        }
        drawCastle(cam, gy);
        drawProps(cam, gy);
        for (const p of S.parts) {
          if (p.life < 0.2 && Math.floor(G.t * 20) % 2) continue;
          G.rect(p.x - cam, p.y, p.s, p.s, p.c);
        }
        drawFogBack(cam, d);
        G.ctx = main;
        ctx.drawImage(wb, 0, 0, W2 * 2, H2 * 2);
        if (WALK) { drawWalk(d, cam); D.draw(); return; }
        if (DRIVE) { drawDrive(d, cam); D.draw(); return; }

        // ---- 原分辨率：他、恶龙和她 ----
        const feet = (gy + FEET) * 2, bx = Math.round(b.x);
        ART.drawHero(P.boy, (bx - cam) * 2, feet, { flip: b.flip, dy: hopY('boy'), walk: b.walking, white: S.t - S.ouch < 0.2 });
        drawFogFront(cam, d);
        // 她站在左边塔顶上（着急地一跳一跳），恶龙在她旁边的城墙前盘旋——放低一点，不会被上面的对话框挡住
        const dxs = (DRAGON_X - cam) * 2;
        if (dxs > -160 && dxs < G.W + 60) {
          const gx = (CASTLE_X + 2 - cam) * 2, hop = Math.floor(G.t * 3) % 3 === 0 ? -2 : 0;
          ART.drawHero(P.girl, gx, (gy - 54) * 2 + 2 + hop, { flip: false });
          const dy = (gy - 64) * 2 + Math.round(Math.sin(G.t * 2) * 4), fr = ART.wingFrame(G.t, 7);
          G.draw(ART.dragon(fr), (CASTLE_X + 8 - cam) * 2, dy, 2);
        }

        // 还没互动过的东西头上的提示：能升级装备的是金色星光，其他是小爱心
        const blink = Math.floor(G.t * 2.5) % 2;
        for (const it of ITEMS) {
          if (used(it)) continue;
          const [rx, ry, rw] = itemAt(it, gy), sx = (rx + rw / 2 - cam) * 2, sy = ry * 2 - 12 + (blink ? -2 : 0);
          if (sx < -4 || sx > G.W + 4) continue;
          if (it.up) {
            G.rect(sx - 4, sy + 3, 9, 1, '#ffd23f');
            G.rect(sx, sy - 1, 1, 9, '#ffd23f');
            G.rect(sx - 1, sy + 2, 3, 3, '#fff6d0');
          } else G.draw(G.SPR.heartS, sx - 2, sy + 1);
        }
        if (S.bubbles.boy) UI.bubble(S.bubbles.boy.text, (bx - cam) * 2, feet - 42 + hopY('boy'));

        // 区域名
        const rt = S.t - S.regionT;
        if (rt < 2.2 && S.region >= 0 && !S.cut) {
          const c = ['#2f8a55', '#c07020', '#b388ff'][S.region];
          if (rt > 0.3 || Math.floor(G.t * 12) % 2) G.text(TEXT.regions[S.region], G.W / 2, Math.round(G.H * 0.3), { color: '#ffffff', align: 'center', shadow: c });
        }

        // 顶栏：武器等级、生命、特殊道具
        UI.topBar('', '', '#ffd23f');
        G.text('Lv' + GAME.weapon, 6, 6, { color: '#ffffff' });
        UI.hearts(28, 6, G.maxHp(), G.maxHp());
        if (GAME.special) { G.rect(G.W - 34, 5, 2, 5, '#c2185b'); G.rect(G.W - 28, 5, 2, 5, '#c2185b'); G.rect(G.W - 34, 9, 8, 2, '#ff8fb3'); }
        if (!S.cut) {
          const br = UI.btnRects(), holds = Object.values(S.hold);
          UI.arrowBtn(br.L[0], br.L[1], -1, holds.includes('L'));
          UI.arrowBtn(br.R[0], br.R[1], 1, holds.includes('R'));
        }
        if (S.cutDone) {
          const on = Math.floor(G.t * 10) % 2;
          if (on) ART.logo('BATTLE!', Math.round(G.H * 0.42), '#ff4d6d', 3, '#ffb3c6');
        }
        D.draw();
      },

      down(x, y, id) {
        if (D.tap() || AUTO) return;
        if (UI.tapTopBar(x, y) || S.cut) return;
        const k = UI.hitArrow(x, y);
        if (k) { S.hold[id] = k; return; }
        const { gy } = dims(), cam = camOf(dims()), wx = x / 2 + cam, wy = y / 2;
        const it = ITEMS.find(o => {
          if (used(o) && o.once !== false) return false;
          const [rx, ry, rw, rh] = itemAt(o, gy);
          return wx >= rx - 3 && wx < rx + rw + 3 && wy >= ry - 4 && wy < ry + rh + 4;
        });
        if (it) { S.boy.target = it.x + (it.x > S.boy.x ? -10 : 10); S.boy.pending = it; A.play('blip'); }
        else if (wy > gy - 30) { S.boy.target = G.clamp(wx, 30, TRIGGER_X + 1); S.boy.pending = null; }
      },

      up(x, y, id) { delete S.hold[id]; },
      _state: S,
    };
    return scene;
  };
})();
