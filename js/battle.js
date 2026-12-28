/* 闯城堡：横版闯关
   - 城堡一共 4 层：1F～3F 每层都有恶龙召唤出来的小怪，走到最右边的楼梯门就上楼；顶楼和恶龙对决
   - 操作：左下 ← →，右下「跳」；弹弓朝面向的方向自动射击，也可以跳起来踩扁小怪
   - 掉进岩浆坑：扣 10 点生命，回到掉下去之前站的地方
   - 顶楼：她被关在恶龙身后的笼子里。捡到了特殊道具（小恶魔发箍）时，恶龙只剩 1/10 血会暂停提示使用 →
     她在笼子里变身、从背后偷袭恶龙，打掉当前血量的 8 成 → 恶龙晕倒，他边靠近边射击完成击杀
   - 打赢：两人抱在一起；被打倒：点击从这一层重来
   场景画在一半分辨率的画布上再放大；角色、小怪、恶龙、子弹、文字画在原分辨率上
   调试：?battle=0～3 直接从某一层开始 */
(function () {
  // ================= 文字和数值都在这里 =================
  const TEXT = {
    floors: [['1F', '城堡一层'], ['2F', '城堡二层'], ['3F', '城堡三层'], ['TOP', '恶龙的顶楼']],
    summon: '恶龙召唤了手下！',
    help1: '←→ 移动，「跳」键跳起来',
    help2: '弹弓自动射击，也能踩扁小怪',
    stairs: '上楼！',
    bossHi: '居然闯到这里来了！',
    girlHi: '老公！我在这里！',
    ready: '可以使用特殊道具了！',
    button: '使用 小恶魔发箍',
    girlPower: '敢欺负我？！\n看招！',
    stunned: '恶龙晕倒了！',
    charge: '趁现在！冲啊！',
    win: '恶龙被打败啦！',
    end: '~ 情人节快乐 ♥ ~',
    restart: '点击重新开始',
    lose: '被打倒了…',
    retry: '点击从这一层重来',
    jump: '跳',
  };
  const DRAGON_HP = 3600;
  // 武器等级 → [射击间隔秒, 是否三连发]
  const WEAPON = [[0.3, false], [0.3, false], [0.22, false], [0.2, true]];
  const T = 16, GRAV = 900, JUMP = 340, RUN = 92, HW = 6, BH = 30;   // 格子大小、重力、起跳速度、跑速、他的半宽和身高
  // 小怪：生命、半宽、身高
  const FOES = { g: { hp: 70, hw: 7, h: 14 }, r: { hp: 100, hw: 7, h: 14 }, b: { hp: 40, hw: 7, h: 9 } };

  // ---------- 关卡（从上往下写，最后一行是地面）----------
  // # 石块  = 木台子  空格 岩浆坑（在地面那一行时）  g 小鬼  r 会扔火球的红小鬼  b 蝙蝠  h 爱心（+10 生命）  D 上楼的门
  const LEVELS = [
    [
      '                  h                                   ',
      '                 ===            ====    b     b       ',
      '      b                     b                         ',
      '        g         r   g        g  g  #   r    g  g  D ',
      '############  #############   #############  #########',
    ],
    [
      '                        b  h                b               ',
      '        b                 ===           ===    b            ',
      '                   ===           b                          ',
      '     g        g r       ##  r g  g     g  g #  r     g g D  ',
      '##########  ######     #############  ############  ########',
    ],
    [
      '                          b           h                         ',
      '            b                        ===             b          ',
      '                    ===                         ===             ',
      '     r        g  #       ##  r          g   r          g  ##r D ',
      '########   ########     ########   ############     ############',
    ],
  ];
  const BOSS_ROWS = [
    '            ',
    '  ==   ==   ',
    '            ',
    '            ',
    '############',
  ];
  // 每层的配色：墙、砖缝、石块、石块顶、石块暗面
  const PAL = [
    ['#2a1f3d', '#221832', '#6a5a7a', '#8a7a9a', '#4a3e5a'],
    ['#2e1a3a', '#24142f', '#6e5578', '#907498', '#4e3a58'],
    ['#3a1a2a', '#2c1220', '#7a5260', '#9a7280', '#583844'],
    ['#1a0a2e', '#1a0a2e', '#6a5a7a', '#8a7a9a', '#4a3e5a'],
  ];
  const SKY = ['#1a0a2e', '#2a1042', '#3e1858', '#5a2266'];

  // ---------- 小怪的像素图 ----------
  const IMP_A = ['.h....h.', '.ph..hp.', '.pppppp.', 'pwkppwkp', 'pppppppp', '.pmmmmp.', '.pppppp.', '.k....k.'];
  const IMP_B = ['.h....h.', '.ph..hp.', '.pppppp.', 'pwkppwkp', 'pppppppp', '.pmmmmp.', '.pppppp.', '..k..k..'];
  const BAT_A = ['p........p', 'pp..pp..pp', 'pppwppwppp', '.pppppppp.', '....pp....'];
  const BAT_B = ['....pp....', '..pwppwp..', '.pppppppp.', 'pp..pp..pp', 'p........p'];
  let foeSpr = null;
  const FOE_SPR = () => foeSpr || (foeSpr = {
    g: [IMP_A, IMP_B].map(r => G.makeSprite(r, { p: '#8a4ab4', h: '#ffd23f', w: '#ffffff', k: '#1b1433', m: '#3a1050' })),
    r: [IMP_A, IMP_B].map(r => G.makeSprite(r, { p: '#d2384a', h: '#ffd23f', w: '#ffffff', k: '#1b1433', m: '#5a0a1a' })),
    b: [BAT_A, BAT_B].map(r => G.makeSprite(r, { p: '#4a2a6a', w: '#ff4d6d' })),
  });

  // 键盘（电脑上玩）：只注册一次
  const KEYS = {};
  if (!G._battleKeys) {
    G._battleKeys = true;
    addEventListener('keydown', e => { KEYS[e.key] = true; if (['ArrowLeft', 'ArrowRight', 'ArrowUp', ' '].includes(e.key)) e.preventDefault(); });
    addEventListener('keyup', e => { KEYS[e.key] = false; });
  }

  G.Battle = function (floor = 0, hp) {
    const A = G.audio, ART = G.ART, P = ART.sprites(), UI = G.UI, GAME = G.GAME;
    const BOSS = floor >= 3, rows = BOSS ? BOSS_ROWS : LEVELS[floor], NR = rows.length;
    const COLS = Math.max(...rows.map(r => r.length)), LW = COLS * T, pal = PAL[Math.min(floor, 3)];
    const F = () => 2 * Math.round((G.H - 66) / 2);   // 地面的 y（他脚踩的地方）
    const lv = Math.max(1, GAME.weapon);

    // ---------- 地形 ----------
    const ch = (c, r) => {
      if (c < 0 || c >= COLS) return '#';
      if (r < 0) return /[#=]/.test(ch(c, 0)) ? '#' : ' ';
      const row = rows[NR - 1 - r];
      return row ? (row[c] || ' ') : ' ';
    };
    // 顶楼的木台子会被火雨烧着、砸碎（过一会儿再长回来）
    const tkey = (c, r) => c + ',' + r;
    const solid = (c, r) => { const k = ch(c, r); return k === '#' || (k === '=' && !(S.wood[tkey(c, r)] || {}).broken); };
    const rowAt = y => Math.ceil((F() - y) / T);
    const solidAt = (x, y) => solid(Math.floor(x / T), rowAt(y));

    // ---------- 读关卡里的东西 ----------
    const foes = [], hearts = [];
    let door = null;
    for (let i = 0; i < NR; i++) {
      const r = NR - 1 - i;
      for (let c = 0; c < rows[i].length; c++) {
        const k = rows[i][c], x = c * T + T / 2, y = () => F() - (r - 1) * T;
        if (FOES[k]) foes.push(Object.assign({ k, x, y0: r, x0: x, vx: 0, vy: 0, dir: -1, active: false, dead: false, cd: 1.5 + Math.random(), ph: Math.random() * 6, hit: 0 }, FOES[k]));
        if (k === 'h') hearts.push({ x, r, got: false });
        if (k === 'D') door = { x, r };
      }
    }

    const S = {
      phase: 'title', pt: 0, t: 0, ft: 0,
      boy: { x: T * 1.5, y: 0, vx: 0, vy: 0, face: 1, ground: false, coyote: 0, hp: hp == null ? G.maxHp() : hp, inv: 0, shot: 0.3 },
      safe: null, hold: {}, jumpBuf: 0, cam: 0,
      bullets: [], fire: [], marks: [], parts: [], floats: [], bubbles: [], specialUsed: false, hitSfx: 0, popSfx: 0,
      dragon: { x: 0, y: 0, hp: DRAGON_HP, hit: 0, flip: false, cd: 2, n: 0, stunned: false, gone: false, h0: 0, hs: 0 },
      girl: { mode: 'cage', x: 0, y: 0, vy: 0 },
      cage: true,
      wood: {},   // 木台子的状态：hits 被砸几下 / burn 还要烧几秒 / broken 碎了 / re 几秒后长回来
    };
    const boy = S.boy, dr = S.dragon, girl = S.girl;
    boy.y = F();
    S.lastF = F();
    for (const f of foes) f.y = F() - (f.y0 - 1) * T - (f.k === 'b' ? T / 2 : 0);
    const cageX = () => LW - 18;
    if (BOSS) { dr.x = LW - 70; dr.y = F() - 70; girl.x = cageX(); girl.y = F(); }

    let wb = null, sky = null, skyKey = '';
    const part = o => S.parts.push(Object.assign({ vx: 0, vy: 0, g: 0, s: 2 }, o));
    const float = (text, x, y, c = '#ffffff') => S.floats.push({ text, x, y, c, life: 1.4 });
    const say = (text, who, life = 2) => { S.bubbles = S.bubbles.filter(b => b.who !== who); S.bubbles.push({ text, who, life }); };
    const setPhase = p => { S.phase = p; S.pt = 0; };
    function burst(x, y, n, cols, sp = 60) {
      for (let i = 0; i < n; i++) {
        const a = G.rand(0, Math.PI * 2), v = G.rand(sp * 0.3, sp);
        part({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: G.rand(0.3, 0.7), c: G.pick(cols) });
      }
    }
    const poof = (x, y) => burst(x, y, 12, ['#8a4ab4', '#c08ad8', '#3a1050', '#ffffff'], 40);

    // ---------- 碰撞：先横着走、再竖着走，撞到石块就贴着停下 ----------
    function moveX(e, dx, hw, h) {
      if (!dx) return false;
      const nx = e.x + dx, edge = nx + Math.sign(dx) * hw;
      for (const yy of [e.y - 2, e.y - h / 2, e.y - h + 1]) {
        if (solidAt(edge, yy)) {
          const c = Math.floor(edge / T);
          e.x = dx > 0 ? c * T - hw - 0.01 : (c + 1) * T + hw + 0.01;
          return true;
        }
      }
      e.x = nx;
      return false;
    }
    function moveY(e, dy, hw, h) {
      const ny = e.y + dy;
      e.ground = false;
      if (dy >= 0) {
        for (const xx of [e.x - hw + 1, e.x + hw - 1]) {
          if (solidAt(xx, ny)) { e.y = F() - rowAt(ny) * T; e.vy = 0; e.ground = true; return; }
        }
      } else {
        for (const xx of [e.x - hw + 1, e.x + hw - 1]) {
          const r = rowAt(ny - h);
          if (solidAt(xx, ny - h)) { e.y = F() - r * T + T + h; e.vy = 0; return; }
        }
      }
      e.y = ny;
    }

    // ---------- 他受伤 / 射击 ----------
    function hurt(srcX, n = 10, knock = true) {
      if (boy.inv > 0 || !['play', 'fight'].includes(S.phase)) return;
      boy.hp -= n;
      boy.inv = 1.3;
      if (knock) { boy.vx = Math.sign(boy.x - srcX || 1) * 130; boy.vy = -170; }
      A.play('hurt');
      G.shake = 4;
      burst(boy.x - S.cam, boy.y - 18, 10, ['#ff5a36', '#ffd23f', '#ffffff']);
      if (boy.hp <= 0) { boy.hp = 0; setPhase('lose'); S.fire = []; A.stopBgm(); A.play('thud'); }
    }
    function shoot(dir = boy.face) {
      const [, tri] = WEAPON[lv], x = boy.x + dir * 8, y = boy.y - 19;
      // 自动瞄准：顶楼瞄恶龙；其他楼层瞄面前最近的小怪（斜上斜下都能打到）
      let a = dir > 0 ? 0 : Math.PI, range = 0.38, tgt = null;
      if (BOSS && !dr.gone && (S.phase === 'fight' || S.phase === 'approach')) { tgt = [dr.x, dr.y + 8]; range = 1.2; }
      else {
        let best = 115;
        for (const f of foes) {
          if (f.dead || !f.active) continue;
          const tx = f.x, ty = f.y - f.h / 2, dx = (tx - x) * dir, dy = ty - y;
          if (dx < 4 || Math.abs(dy) > dx * 1.7 + 12) continue;
          const d = Math.hypot(dx, dy);
          if (d < best) { best = d; tgt = [tx, ty]; }
        }
      }
      if (tgt) a = Math.atan2(tgt[1] - y, tgt[0] - x);
      const add = da => S.bullets.push({ x, y, vx: Math.cos(a + da) * 300, vy: Math.sin(a + da) * 300, life: range });
      S.flash = 0.06;
      add(0);
      if (tri) { add(-0.22); add(0.22); }
      if ((S.shotSfx = (S.shotSfx || 0) + 1) % 2) A.play('shoot');
    }

    // ---------- 恶龙 ----------
    const dTop = () => [dr.x - ART.DRAGON_W, dr.y - ART.DRAGON_H];
    const mirror = sx => (dr.flip ? (ART.DRAGON_W - sx) : sx) * 2;
    const mouthPos = () => { const [x, y] = dTop(); return [x + mirror(3), y + 32]; };
    const headPos = () => { const [x, y] = dTop(); return [x + mirror(10), y + 18]; };
    const hitDragon = (x, y) => BOSS && !dr.gone && Math.abs(x - dr.x) < 40 && y > dr.y - 36 && y < dr.y + 38;
    function dragonAttack() {
      const [mx, my] = mouthPos(), angry = dr.hp < DRAGON_HP * 0.6, fy = F();
      const fire = (y, vx, vy = 0, g = 0) => S.fire.push({ x: mx, y, vx, vy, g });
      dr.n++;
      const kind = dr.n % 3;   // 0 地面火球  1 火雨  2 召唤小鬼（生气后，否则火雨）
      if (kind === 2 && angry && foes.filter(f => !f.dead).length < 3) {
        // 召唤两只小鬼
        A.play('roar');
        float(TEXT.summon, G.W / 2, 64, '#c08ad8');
        for (const x of [LW * 0.3, LW * 0.5]) {
          const f = Object.assign({ k: 'g', x, y: fy - 60, x0: x, vx: 0, vy: 0, dir: -1, active: true, dead: false, cd: 2, ph: 0, hit: 0 }, FOES.g);
          foes.push(f);
          poof(x - S.cam, fy - 66);
        }
        dr.cd = 1.6;
        return;
      }
      if (kind === 1) {
        // 火雨：先在地上标出落点（一闪一闪），过一会儿火球从天上砸下来——看到标记就躲开
        const xs = [G.clamp(boy.x, 12, LW - 12)], n = angry ? 4 : 3;
        for (let tries = 0; xs.length < n && tries < 40; tries++) { const x = G.rand(12, LW - 12); if (xs.every(o => Math.abs(o - x) > 28)) xs.push(x); }
        for (const x of xs) S.marks.push({ x, t: 0.9 });
        A.play('rumble');
        dr.cd = angry ? 2 : 2.4;
        return;
      }
      A.play('fireball');
      // 吐一颗火球落到地上，再贴着地面滚过来：跳过去
      fire(my, -60, 40, 500);
      S.fire[S.fire.length - 1].roll = true;
      // 生气后：再朝他慢慢飞一颗
      if (angry) { const a = Math.atan2(boy.y - 18 - my, boy.x - mx); fire(my, Math.cos(a) * 80, Math.sin(a) * 80); }
      dr.cd = angry ? 1.6 : 2;
    }
    // 一整块木台子（左右连着的 = ）
    function plank(c, r) {
      let a = c, b = c;
      while (ch(a - 1, r) === '=') a--;
      while (ch(b + 1, r) === '=') b++;
      const out = [];
      for (let i = a; i <= b; i++) out.push(i);
      return out;
    }
    const wd = (c, r) => S.wood[tkey(c, r)] || (S.wood[tkey(c, r)] = { hits: 0, burn: 0, broken: false, re: 0 });
    // 火雨砸到木台子：烧起来，第二下就碎掉
    function hitPlank(c, r) {
      const cs = plank(c, r), hits = wd(c, r).hits + 1, fy = F();
      for (const i of cs) {
        const w = wd(i, r);
        w.hits = hits;
        if (hits >= 2) {
          w.broken = true; w.burn = 0; w.re = 7;
          burst(i * T + T / 2 - S.cam, fy - r * T + 2, 8, ['#8a5a3c', '#5a3d2b', '#ff9f1c', '#ffd23f'], 80);
        } else w.burn = 1.8;
      }
      if (hits >= 2) { A.play('thud'); G.shake = Math.max(G.shake, 3); }
    }
    // 火球砸到地上 / 台子上：往两边溅出小火星
    function splash(x, y) {
      for (const d of [-1, 1]) S.fire.push({ x: x + d * 4, y: y - 3, vx: d * 80, vy: 0, g: 0, small: true, life: 0.55 });
    }

    function damage(n) {
      if (S.phase !== 'fight') return;
      dr.hp = Math.max(0, dr.hp - n);
      if (S.t - (dr.flashT || -9) > 0.25) { dr.hit = 0.05; dr.flashT = S.t; }   // 被打中时闪白，最多每 0.25 秒闪一下
      if ((S.hitSfx -= 1) <= 0) { A.play('hit'); S.hitSfx = 2; }
      if (GAME.special && !S.specialUsed && dr.hp <= DRAGON_HP * 0.1) {
        setPhase('prompt');
        A.play('sparkle');
        S.fire = [];
        return;
      }
      if (dr.hp <= 0) win();
    }
    function win() {
      setPhase('win');
      A.play('boom');
      A.startBgm('love');
      G.flash = 0.6;
      G.shake = 5;
      S.fire = [];
      for (const f of foes) if (!f.dead) { f.dead = true; poof(f.x - S.cam, f.y - 6); }
      float(TEXT.win, G.W / 2, 70, '#ffd23f');
    }
    const specialBtn = () => { const w = 132, h = 28; return [Math.round((G.W - w) / 2), Math.round(G.H * 0.46), w, h]; };
    function useSpecial() {
      S.specialUsed = true;
      setPhase('special');
      dr.h0 = dr.hp;
      A.play('transform');
      G.flash = 0.6;
    }

    // ---------- 按钮 ----------
    const BTN = 40, btnY = () => G.H - BTN - 11;
    const BTNS = () => ({ L: [6, btnY()], R: [6 + BTN + 8, btnY()], J: [G.W - BTN - 8, btnY()] });
    function hitBtn(x, y) {
      const b = BTNS();
      for (const k in b) { const [bx, by] = b[k]; if (x >= bx - 4 && x < bx + BTN + 4 && y >= by - 6 && y < by + BTN + 8) return k; }
      return null;
    }
    const held = k => Object.values(S.hold).includes(k);
    const controls = () => !['title', 'prompt', 'special', 'approach', 'win', 'lose', 'clear', 'bossIntro'].includes(S.phase);

    // ---------- 画背景（半分辨率） ----------
    function drawBg(W2, H2) {
      const cam2 = Math.round(S.cam / 2), fy2 = F() / 2;
      if (BOSS) {
        if (skyKey !== W2 + 'x' + fy2) { sky = G.bands(W2, Math.ceil(fy2) + 1, SKY); skyKey = W2 + 'x' + fy2; }
        G.ctx.drawImage(sky, 0, 0);
        for (let k = 0; k < 4; k++) {
          const x = ((k * 37 + G.t * (3 + k)) % (W2 + 40)) - 20, y = 22 + k * 13;
          G.rect(x, y, 26, 4, '#2a1438'); G.rect(x + 4, y - 3, 16, 3, '#2a1438');
        }
        for (const [x, h] of [[6, 40], [W2 * 0.42, 30], [W2 - 20, 50]]) {
          G.rect(x, fy2 - h, 12, h, '#241038');
          for (let j = 0; j < 8; j++) G.rect(x + 6 - Math.round(j * 0.8) - 1, fy2 - h - 8 + j, Math.round(j * 1.6) + 2, 1, '#241038');
          G.rect(x + 5, fy2 - h + 8, 2, 3, Math.floor(G.t * 5 + x) % 3 ? '#ff5a36' : '#ffb347');
        }
        if (Math.sin(G.t * 2.3) * Math.sin(G.t * 5.1) > 0.93) { G.ctx.fillStyle = 'rgba(255,255,255,0.22)'; G.ctx.fillRect(0, 0, W2, H2); }
      } else {
        // 城堡里面：砖墙（慢一点滚动，显得远）、拱形窗、墙上的旗子
        G.rect(0, 0, W2, H2, pal[0]);
        const pc = Math.round(cam2 * 0.5);
        for (let y = 2, r = 0; y < H2; y += 6, r++) {
          G.rect(0, y, W2, 1, pal[1]);
          for (let x = -((pc + (r % 2) * 6) % 12); x < W2; x += 12) G.rect(x, y - 5, 1, 5, pal[1]);
        }
        for (let wx = 20; wx < LW / 4 + 80; wx += 70) {
          const x = wx - pc;
          if (x < -20 || x > W2 + 20) continue;
          const y = Math.max(22, fy2 - 70);
          G.rect(x - 1, y - 1, 14, 24, '#120a1e');
          G.circle(x + 6, y + 4, 7, '#120a1e');
          G.rect(x, y + 4, 12, 18, '#2a3a6a');
          G.circle(x + 6, y + 4, 6, '#2a3a6a');
          G.rect(x + 5, y - 2, 2, 24, '#120a1e'); G.rect(x, y + 10, 12, 1, '#120a1e');
          G.rect(x + 8, y + 2, 2, 2, '#fff6d0');
          // 旗子
          const bx = x + 34, by = y - 4;
          G.rect(bx, by, 10, 16, '#7a1830'); G.rect(bx, by, 10, 2, '#ffd23f');
          G.rect(bx, by + 16, 3, 3, '#7a1830'); G.rect(bx + 7, by + 16, 3, 3, '#7a1830');
          G.rect(bx + 3, by + 6, 4, 4, '#ffd23f'); G.rect(bx + 4, by + 7, 2, 2, '#1b1433');
        }
      }
      // 火把（跟着地形一起滚动）
      if (!BOSS) {
        for (let wx = 40; wx < LW / 2; wx += 56) {
          const x = wx - cam2, y = fy2 - 34;
          if (x < -6 || x > W2 + 6) continue;
          G.rect(x, y, 2, 6, '#5a3d2b');
          const fl = Math.floor(G.t * 8 + wx) % 3;
          G.rect(x - 1, y - 4 - fl % 2, 4, 4 + fl % 2, '#ff5a36'); G.rect(x, y - 3, 2, 3, fl ? '#ffd23f' : '#ffb347');
        }
      }
      // 地形
      const c0 = Math.floor(S.cam / T) - 1, c1 = c0 + Math.ceil(G.W / T) + 2;
      for (let c = c0; c <= c1; c++) {
        const x = c * T / 2 - cam2;
        if (!solid(c, 0)) {
          // 岩浆坑
          const wave = Math.round(Math.sin(G.t * 3 + c) * 1);
          G.rect(x, fy2 + 4 + wave, T / 2, H2, '#c8321e');
          G.rect(x, fy2 + 4 + wave, T / 2, 1, '#ffb347');
          if ((c + Math.floor(G.t * 4)) % 3 === 0) G.rect(x + 3, fy2 + 7, 2, 1, '#ffd23f');
          continue;
        }
        for (let r = 0; r < NR + 1; r++) {
          if (!solid(c, r)) continue;
          const y = fy2 - r * T / 2, wood = ch(c, r) === '=';
          if (wood) {
            const w = S.wood[tkey(c, r)] || {};
            G.rect(x, y, T / 2, 4, '#5a3d2b'); G.rect(x, y, T / 2, 1, w.hits ? '#6a4030' : '#c08a5a'); G.rect(x, y + 1, T / 2, 2, w.hits ? '#4a2e22' : '#8a5a3c');
            G.rect(x + 3, y + 1, 1, 2, '#5a3d2b');
            if (w.hits) G.rect(x + 5, y, 1, 3, '#1b1433');   // 裂缝
            if (w.burn > 0) {
              const fl = Math.floor(G.t * 10 + c) % 2;
              G.rect(x + 1, y - 2 - fl, 2, 2 + fl, '#ff5a36'); G.rect(x + 5, y - 3 + fl, 2, 3 - fl, '#ff9f1c'); G.rect(x + 2, y - 1, 1, 1, '#ffd23f');
            }
            continue;
          }
          G.rect(x, y, T / 2, r === 0 ? H2 - y : T / 2, pal[2]);
          G.rect(x, y, T / 2, 1, solid(c, r + 1) ? pal[2] : pal[3]);
          G.rect(x + T / 2 - 1, y, 1, T / 2, pal[4]);
          G.rect(x, y + 4, T / 2, 1, pal[4]);
          G.rect(x + (r % 2 ? 2 : 5), y + 1, 1, 3, pal[4]);
          if (r === 0) for (let yy = y + 8; yy < H2; yy += 4) { G.rect(x, yy, T / 2, 1, pal[4]); G.rect(x + ((yy / 4) % 2 ? 2 : 6), yy - 3, 1, 3, pal[4]); }
        }
      }
    }

    function drawDoor() {
      if (!door) return;
      const x = Math.round(door.x - S.cam), y = F() - (door.r - 1) * T;
      G.rect(x - 11, y - 34, 22, 34, '#2a1a14');
      G.circle(x, y - 34, 11, '#2a1a14');
      G.rect(x - 9, y - 32, 18, 32, '#8a5a3c');
      G.circle(x, y - 32, 9, '#8a5a3c');
      for (let i = -6; i <= 6; i += 4) G.rect(x + i, y - 38, 1, 38, '#6e4630');
      G.rect(x + 5, y - 16, 2, 2, '#ffd23f');
      // 头上的向上箭头，一跳一跳
      const b = Math.floor(G.t * 3) % 2;
      G.rect(x - 1, y - 58 - b, 2, 8, '#ffd23f');
      G.rect(x - 3, y - 56 - b, 6, 1, '#ffd23f'); G.rect(x - 2, y - 57 - b, 4, 1, '#ffd23f');
    }
    function drawFoe(f) {
      if (f.dead || !f.active) return;
      const spr = FOE_SPR()[f.k][Math.floor(G.t * (f.k === 'b' ? 8 : 5) + f.ph) % 2];
      const x = Math.round(f.x - S.cam), sc = 2;
      G.draw(f.hit > 0 ? ART.whiteOf(spr) : spr, x - spr.width * sc / 2, Math.round(f.y) - spr.height * sc, sc, f.dir > 0);
    }
    function drawDragon() {
      if (!BOSS || dr.gone) return;
      const [x, y] = dTop(), fr = dr.stunned ? 1 : ART.wingFrame(S.t, 8);
      const white = dr.hit > 0 || (S.phase === 'win' && Math.floor(S.pt * 14) % 2);
      G.draw(ART.dragon(fr, white), Math.round(x - S.cam), Math.round(y), 2, dr.flip);
      if (dr.stunned) {
        const [hx, hy] = headPos();
        for (let k = 0; k < 3; k++) {
          const a = S.t * 4 + k * 2.1, sx = hx - S.cam + Math.cos(a) * 14, sy = hy - 14 + Math.sin(a) * 4;
          G.rect(sx - 2, sy, 5, 1, '#ffd23f'); G.rect(sx, sy - 2, 1, 5, '#ffd23f');
        }
      }
    }
    function drawCage(front) {
      if (!BOSS || !S.cage) return;
      const x = Math.round(cageX() - S.cam), y = F();
      if (!front) { G.rect(x - 13, y - 46, 26, 46, 'rgba(20,10,30,0.35)'); return; }
      G.rect(x - 14, y - 48, 28, 3, '#3a3040'); G.rect(x - 14, y - 2, 28, 2, '#3a3040');
      for (let i = -12; i <= 12; i += 6) G.rect(x + i, y - 46, 2, 44, '#7a7088');
      G.rect(x - 2, y - 52, 4, 4, '#3a3040');
      if (S.phase === 'special' && S.pt < 0.4 && Math.floor(S.pt * 20) % 2) G.rect(x - 14, y - 48, 28, 48, 'rgba(255,77,109,0.5)');
    }
    function drawGirl() {
      if (!BOSS) return;
      const x = girl.x - S.cam;
      if (girl.mode === 'boss') {
        const r = 32 + Math.sin(S.t * 6) * 3;
        G.circle(x, girl.y - 30, r, 'rgba(255,77,109,0.18)');
        G.circle(x, girl.y - 30, r * 0.7, 'rgba(194,24,91,0.25)');
        ART.drawHero(P.girlBoss, x, girl.y + Math.round(Math.sin(S.t * 3) * 3), { scale: 1.5, flip: true });
        return;
      }
      const shake = girl.mode === 'cage' && S.phase === 'fight' && Math.floor(S.t * 2) % 3 === 0 ? -2 : 0;
      ART.drawHero(P.girl, x, girl.y + shake, { ang: girl.ang || 0, flip: girl.flip });
    }
    function drawBoy() {
      const lose = S.phase === 'lose';
      if (boy.inv > 0 && !lose && Math.floor(S.t * 16) % 2) return;
      const x = boy.x - S.cam, lean = boy.lean || 0, walking = Math.abs(boy.vx) > 10 && boy.ground;
      ART.drawHero(P.boy, x + lean * 4, boy.y, { ang: lose ? -1.45 : 0.14 * lean, walk: walking || S.phase === 'approach', flip: boy.face < 0 });
      if (lose || S.phase === 'win') return;
      // 平举的弹弓
      const d = boy.face, sx = Math.round(x) + d * 12, sy = Math.round(boy.y) - 19;
      G.rect(sx - (d > 0 ? 0 : 3), sy - 3, 4, 1, '#8a5a3c'); G.rect(sx - (d > 0 ? 0 : 3), sy + 3, 4, 1, '#8a5a3c');
      G.rect(sx - d * 3 - (d > 0 ? 0 : 3), sy, 4, 1, '#6e4630'); G.rect(sx + d * 3, sy - 2, 1, 5, '#ff4d6d');
      if (S.flash > 0) { G.rect(sx + d * 6 - 2, sy - 2, 5, 5, '#fff6d0'); G.rect(sx + d * 6 - 1, sy - 1, 3, 3, '#ffd23f'); }
    }
    function jumpBtn(x, y, pressed) {
      const off = pressed ? 2 : 0;
      G.box(x, y + 3, BTN, BTN, '#120d24', '#0b0b1a');
      G.box(x, y + off, BTN, BTN, pressed ? '#ffd23f' : '#c2185b', '#0b0b1a');
      G.rect(x + 2, y + off + 1, BTN - 4, 1, pressed ? '#ffffff' : '#ff8fb3');
      G.text(TEXT.jump, x + BTN / 2, y + off + 14, { color: pressed ? '#1b1433' : '#ffffff', align: 'center' });
    }
    function drawHud() {
      G.rect(0, 0, G.W, 30, 'rgba(27,20,51,0.85)');
      if (BOSS) {
        G.text('恶龙', 5, 4, { color: '#ffb3c6' });
        const bx = 34, bw = G.W - 42, k = dr.hp / DRAGON_HP;
        G.rect(bx - 1, 5, bw + 2, 9, '#ffffff');
        G.rect(bx, 6, bw, 7, '#3a1020');
        G.rect(bx, 6, Math.round(bw * k), 7, k < 0.1 ? '#ffd23f' : '#e23b4b');
        G.rect(bx, 6, Math.round(bw * k), 2, k < 0.1 ? '#fff6d0' : '#ff8a96');
        if (GAME.special && !S.specialUsed) G.rect(bx + Math.round(bw * 0.1), 4, 1, 11, '#ffd23f');
      } else {
        const [tag, name] = TEXT.floors[floor];
        G.text(tag + ' ' + name, 5, 4, { color: '#ffb3c6' });
      }
      UI.hearts(5, 19, Math.max(0, boy.hp), G.maxHp());
      G.text('弹弓Lv' + lv, G.W - 6, 18, { color: '#ffd23f', align: 'right' });
      G.draw(A.muted ? G.SPR.soundOff : G.SPR.soundOn, G.W - 66, 19);
    }

    A.startBgm('battle');
    if (BOSS) A.play('roar');

    const scene = {
      update(dt) {
        dt = Math.min(dt, 1 / 30);
        S.t += dt; S.pt += dt;
        const fy = F();
        // 屏幕高度变了（转屏、地址栏收起）：地面跟着移动，所有东西一起平移
        if (S.lastF !== fy) {
          const d = fy - S.lastF;
          boy.y += d; dr.y += d; girl.y += d;
          if (S.safe) S.safe.y += d;
          for (const f of foes) f.y += d;
          for (const f of S.fire) f.y += d;
          for (const b of S.bullets) b.y += d;
          S.lastF = fy;
        }
        boy.inv = Math.max(0, boy.inv - dt);
        dr.hit = Math.max(0, dr.hit - dt);
        S.jumpBuf -= dt;
        S.flash = (S.flash || 0) - dt;

        if (S.phase === 'title' && S.pt > 1.6) {
          if (BOSS) { setPhase('bossIntro'); say(TEXT.bossHi, 'dragon', 1.6); A.play('roar'); }
          else setPhase('play');
        }
        if (S.phase === 'bossIntro') {
          if (S.pt > 1.6 && !S.bubbles.some(b => b.who === 'girl')) say(TEXT.girlHi, 'girl', 1.6);
          if (S.pt > 3.2) setPhase('fight');
        }

        // ---- 他：左右走、跳、重力 ----
        if (controls() || S.phase === 'title' || S.phase === 'bossIntro') {
          const can = controls();
          const dir = can ? ((held('L') || KEYS.ArrowLeft ? -1 : 0) + (held('R') || KEYS.ArrowRight ? 1 : 0)) : 0;
          const jumpHeld = can && (held('J') || KEYS.ArrowUp || KEYS[' ']);
          if (can && (KEYS.ArrowUp || KEYS[' ']) && !S.kj) S.jumpBuf = 0.12;
          S.kj = KEYS.ArrowUp || KEYS[' '];
          if (boy.inv < 1.05) boy.vx += (dir * RUN - boy.vx) * Math.min(1, dt * 12);
          if (dir) boy.face = dir;
          boy.coyote = boy.ground ? 0.1 : boy.coyote - dt;
          if (can && S.jumpBuf > 0 && boy.coyote > 0) { boy.vy = -JUMP; boy.coyote = 0; S.jumpBuf = 0; A.play('jump'); }
          if (!jumpHeld && boy.vy < -150) boy.vy = -150;
          boy.vy = Math.min(boy.vy + GRAV * dt, 520);
          if (moveX(boy, boy.vx * dt, HW, BH)) boy.vx = 0;
          moveY(boy, boy.vy * dt, HW, BH);
          if (boy.ground && solidAt(boy.x - HW, boy.y + 1) && solidAt(boy.x + HW, boy.y + 1)) S.safe = { x: boy.x, y: boy.y };
          // 掉进岩浆
          if (boy.y > fy + 70) {
            A.play('hurt'); G.shake = 4;
            boy.hp -= 10;
            if (boy.hp <= 0) { boy.hp = 0; setPhase('lose'); A.stopBgm(); A.play('thud'); }
            else { const s = S.safe || { x: T * 1.5, y: fy }; boy.x = s.x - boy.face * 10; boy.y = s.y; boy.vx = 0; boy.vy = 0; boy.inv = 1.3; }
          }
          if (can && (boy.shot -= dt) <= 0) { boy.shot = WEAPON[lv][0]; shoot(); }
        }

        // ---- 镜头 ----
        S.cam = G.clamp(boy.x - G.W * 0.4, 0, Math.max(0, LW - G.W));
        if (BOSS) S.cam = Math.max(0, (LW - G.W) / 2);

        // ---- 小怪 ----
        const live = controls();
        for (const f of foes) {
          if (f.dead) continue;
          f.hit = Math.max(0, f.hit - dt);
          if (!f.active) {
            if (f.x > S.cam - 10 && f.x < S.cam + G.W + 10) { f.active = true; f.cd = 0.4 + Math.random() * 0.4; poof(f.x - S.cam, f.y - 8); if ((S.popSfx -= 1) <= 0) { A.play('pop'); S.popSfx = 1; } }
            continue;
          }
          if (!live) continue;
          if (f.k === 'b') {
            f.t = (f.t || 0) + dt;
            const px = f.x;
            // 他靠近时，蝙蝠朝他俯冲
            const near = Math.abs(boy.x - f.x) < 80;
            f.x0 += (near ? Math.sign(boy.x - f.x0) * 34 : 0) * dt;
            f.dive = G.clamp((f.dive || 0) + (near ? 1 : -1) * dt * 0.8, 0, 1);
            f.x = f.x0 + Math.sin(f.t * 1.3 + f.ph) * 30;
            const home = fy - (f.y0 - 1) * T - T / 2;
            f.y = home + ((boy.y - 16) - home) * f.dive * 0.7 + Math.sin(f.t * 2.7 + f.ph) * 7;
            f.dir = f.x > px ? 1 : -1;
          } else {
            f.vx = f.dir * (f.k === 'r' ? 18 : 32);
            if (moveX(f, f.vx * dt, f.hw, f.h)) f.dir *= -1;
            f.vy = Math.min(f.vy + GRAV * dt, 400);
            moveY(f, f.vy * dt, f.hw, f.h);
            if (f.ground && !solidAt(f.x + f.dir * (f.hw + 2), f.y + 2)) f.dir *= -1;
            if (f.y > fy + 80) f.dead = true;
            // 小鬼：他靠近时会扑过来
            f.jcd = (f.jcd == null ? 0.6 + Math.random() : f.jcd) - dt;
            if (f.k === 'g' && f.ground && f.jcd <= 0 && Math.abs(boy.x - f.x) < 60 && Math.abs(boy.y - f.y) < 40) {
              f.jcd = 1.4 + Math.random() * 0.6;
              f.dir = Math.sign(boy.x - f.x) || 1;
              f.vy = -250;
              f.leap = 0.5;
            }
            if (f.leap > 0) { f.leap -= dt; moveX(f, f.dir * 55 * dt, f.hw, f.h); }
            // 红小鬼：朝他扔火球
            if (f.k === 'r' && (f.cd -= dt) <= 0 && Math.abs(boy.x - f.x) < 130) {
              f.cd = 1.7 + Math.random() * 0.5;
              f.dir = Math.sign(boy.x - f.x) || 1;
              // 瞄准他现在站的位置扔（飞行约 0.85 秒）
              S.fire.push({ x: f.x, y: f.y - 12, vx: G.clamp((boy.x - f.x) / 0.85, -120, 120), vy: -110, g: 260, small: true });
              A.play('fireball');
            }
          }
          // 碰到他：从上面踩下去就踩扁，否则他受伤
          const top = f.y - f.h;
          if (Math.abs(boy.x - f.x) < HW + f.hw && boy.y > top && boy.y - BH < f.y) {
            if (boy.vy > 30 && boy.y - top < 10) {
              f.dead = true; boy.vy = -250; A.play('pop');
              burst(f.x - S.cam, f.y - 6, 12, ['#8a4ab4', '#ffffff', '#ffd23f']);
              float('踩！', f.x - S.cam, f.y - 26, '#ffd23f');
            } else hurt(f.x);
          }
        }

        // ---- 爱心、楼梯门 ----
        for (const h of hearts) {
          const hy = fy - (h.r - 1) * T - T / 2;
          if (!h.got && Math.abs(boy.x - h.x) < 12 && Math.abs(boy.y - 14 - hy) < 20) {
            h.got = true;
            boy.hp = Math.min(G.maxHp(), boy.hp + 10);
            A.play('coin');
            float('生命 +10', h.x - S.cam, hy - 14, '#ff8fb3');
          }
        }
        if (door && S.phase === 'play' && Math.abs(boy.x - door.x) < 12 && boy.y > fy - (door.r - 1) * T - 36 && boy.y < fy - (door.r - 1) * T + 2) {
          setPhase('clear');
          A.play('coin');
          float(TEXT.stairs, door.x - S.cam, fy - (door.r - 1) * T - 70, '#ffd23f');
        }
        if (S.phase === 'clear' && S.pt > 0.7 && !S.going) { S.going = true; G.transition(() => G.Battle(floor + 1, boy.hp)); }

        // ---- 恶龙 ----
        if (BOSS) {
          if (S.phase === 'fight' || S.phase === 'bossIntro' || S.phase === 'title') {
            S.ft += dt;
            // 恶龙一直在右上方的空中盘旋，不会撞到他；他的弹弓会自动瞄准它
            dr.x = LW - 64 + Math.sin(S.ft * 0.5) * 24;
            dr.y = Math.max(78, fy - 112 + Math.sin(S.ft * 1.3) * 8);
            dr.flip = false;
          }
          if (S.phase === 'fight') {
            if ((dr.cd -= dt) <= 0) dragonAttack();
          }
          // ---- 变身偷袭 ----
          if (S.phase === 'special') {
            const p = S.pt;
            if (p > 0.4 && girl.mode === 'cage') {
              girl.mode = 'boss'; S.cage = false; G.flash = 0.5; G.shake = 4; A.play('boom');
              burst(cageX() - S.cam, fy - 24, 30, ['#7a7088', '#ff4d6d', '#ffffff', '#c2185b'], 90);
            }
            if (girl.mode === 'boss') { girl.y += (fy - 16 - girl.y) * Math.min(1, dt * 4); girl.x += (cageX() - 4 - girl.x) * Math.min(1, dt * 4); }
            if (p > 0.6 && p < 0.9) dr.flip = Math.floor(p * 12) % 2 === 0;   // 恶龙慌张地回头
            if (p > 0.9 && !S.saidPower) { S.saidPower = true; say(TEXT.girlPower, 'girl', 1.4); }
            if (p > 1.4 && p < 2.8) {
              dr.flip = true;
              if (Math.random() < dt * 22) S.parts.push({ spr: G.SPR.heartS, x: girl.x - S.cam - 12, y: girl.y - 40, vx: (dr.x - girl.x) * 2.6 + G.rand(-20, 20), vy: (dr.y - girl.y + 40) * 2.6 + G.rand(-20, 20), g: 0, life: 0.38, big: true });
              dr.hp = dr.h0 - dr.h0 * 0.8 * Math.min(1, (p - 1.4) / 1.4);
              dr.hit = Math.floor(p * 10) % 2 ? 0.05 : 0;
              if (Math.floor(p * 8) !== Math.floor((p - dt) * 8)) { A.play('hit'); G.shake = 2; burst(dr.x - S.cam + G.rand(-20, 20), dr.y + G.rand(-15, 15), 6, ['#ff4d6d', '#ffffff', '#ffb3c6']); }
            }
            if (p > 2.8 && !dr.stunned) { dr.stunned = true; dr.hs = dr.hp; A.play('thud'); G.shake = 4; float(TEXT.stunned, G.W / 2, 70, '#ffd23f'); }
            if (dr.stunned) { dr.y = Math.min(fy - 40, dr.y + 260 * dt); dr.flip = false; }
            if (p > 3.6) { setPhase('approach'); float(TEXT.charge, G.W / 2, 90, '#ffffff'); A.play('jump'); S.ax0 = boy.x; }
          }
          if (S.phase === 'approach') {
            const k = Math.min(1, S.pt / 2.6), x1 = Math.min(S.ax0, dr.x - 60);
            boy.x = S.ax0 + (x1 - S.ax0) * G.ease.inOut(k);
            boy.face = 1; boy.y = fy; boy.vx = 20;
            if ((boy.shot -= dt) <= 0) { boy.shot = 0.14; shoot(1); }
            dr.hp = dr.hs * (1 - k);
            if (k >= 1) win();
          }
          // ---- 结局 ----
          if (S.phase === 'win') {
            const p = S.pt, mid = S.cam + G.W / 2;
            if (!dr.gone && Math.random() < dt * 8) burst(dr.x - S.cam + G.rand(-36, 36), dr.y + G.rand(-30, 25), 10, ['#ff9f1c', '#ffd23f', '#ffffff', '#7a2a8a'], 70);
            if (p > 1.2 && !dr.gone) { dr.gone = true; burst(dr.x - S.cam, dr.y, 50, ['#ffffff', '#ffd23f', '#a64ab4', '#ff4d6d'], 110); A.play('boom'); G.flash = 0.5; }
            if (girl.mode === 'cage' && p > 1.3) { girl.mode = 'free'; S.cage = false; A.play('pop'); burst(cageX() - S.cam, fy - 24, 24, ['#7a7088', '#ffffff', '#ffd23f'], 80); }
            if (girl.mode === 'boss' && p > 1.4) { girl.mode = 'fall'; G.flash = 0.4; burst(girl.x - S.cam, girl.y - 20, 20, ['#ff4d6d', '#ffffff']); girl.vy = 0; A.play('sparkle'); }
            if (girl.mode === 'fall') { girl.vy += 300 * dt; girl.y += girl.vy * dt; if (girl.y >= fy) { girl.y = fy; girl.mode = 'free'; A.play('step'); } }
            boy.vy = 0; boy.y += (fy - boy.y) * Math.min(1, dt * 4);
            if (p > 1.8) boy.x += (mid - 12 - boy.x) * Math.min(1, dt * 3);
            if (girl.mode === 'free' && p > 1.8) { girl.x += (mid + 12 - girl.x) * Math.min(1, dt * 3); girl.flip = true; }
            if (p > 3 && girl.mode === 'free') {
              const lean = Math.min(1, (p - 3) / 0.3);
              girl.ang = -0.14 * lean; boy.lean = lean; boy.face = 1;
              if (!S.hugged) { S.hugged = true; A.play('love'); }
              if (Math.random() < dt * 6) S.parts.push({ spr: G.SPR.heartS, x: G.W / 2 + G.rand(-10, 10), y: fy - 40, vx: G.rand(-25, 25), vy: G.rand(-60, -30), g: 0, life: 1.6 });
            }
          }
        }

        // ---- 子弹、火球、粒子 ----
        for (const b of S.bullets) {
          b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
          if (solidAt(b.x, b.y)) { b.dead = true; burst(b.x - S.cam, b.y, 3, ['#c8c0d0', '#ffffff']); continue; }
          for (const f of foes) {
            if (f.dead || !f.active) continue;
            if (Math.abs(b.x - f.x) < f.hw + 2 && b.y > f.y - f.h - 2 && b.y < f.y + 2) {
              b.dead = true; f.hp -= GAME.atk; f.hit = 0.12;
              if (f.k !== 'b') moveX(f, Math.sign(b.vx) * 4, f.hw, f.h);   // 被打得往后一退
              burst(b.x - S.cam, b.y, 4, ['#ffffff', '#ffd23f']);
              if (f.hp <= 0) { f.dead = true; A.play('pop'); G.shake = Math.max(G.shake, 2); burst(f.x - S.cam, f.y - 6, 16, ['#8a4ab4', '#ffffff', '#ffd23f', '#ff4d6d'], 80); }
              else A.play('hit');
              break;
            }
          }
          if (!b.dead && hitDragon(b.x, b.y)) { b.dead = true; burst(b.x - S.cam, b.y, 3, ['#ffffff', '#ffd23f']); damage(GAME.atk); }
        }
        S.bullets = S.bullets.filter(b => !b.dead && b.life > 0);
        // 火雨的落点：时间到了就从天上掉火球
        for (const m of S.marks) if ((m.t -= dt) <= 0 && !m.done) { m.done = true; S.fire.push({ x: m.x, y: 30, vx: 0, vy: 260, g: 0, fall: true }); }
        S.marks = S.marks.filter(m => !m.done);
        // 木台子：烧着的会烫脚，碎掉的过几秒长回来（他站在那儿时先不长）
        for (const k in S.wood) {
          const w = S.wood[k], [c, r] = k.split(',').map(Number);
          if (w.burn > 0) w.burn -= dt;
          if (w.broken && (w.re -= dt) <= 0) {
            const top = fy - r * T;
            if (!(Math.abs(boy.x - (c * T + T / 2)) < T / 2 + HW && boy.y > top - 2 && boy.y - BH < top + T)) {
              w.broken = false; w.hits = 0; poof(c * T + T / 2 - S.cam, top + 2);
            }
          }
        }
        if (boy.ground && S.phase === 'fight') {
          const c = Math.floor(boy.x / T), r = rowAt(boy.y + 1);
          if (ch(c, r) === '=' && (S.wood[tkey(c, r)] || {}).burn > 0) hurt(boy.x);
        }
        for (const f of S.fire) {
          f.vy += (f.g || 0) * dt; f.x += f.vx * dt; f.y += f.vy * dt;
          if (f.roll && f.y >= fy - 6) { f.y = fy - 6; f.vy = 0; f.g = 0; f.vx = -130; f.roll = false; f.rolling = true; burst(f.x - S.cam, fy - 4, 5, ['#ff9f1c', '#ffd23f']); }
          if (f.life != null && (f.life -= dt) <= 0) { f.dead = true; continue; }
          if (f.fall && solidAt(f.x, f.y + 3)) {
            f.dead = true; G.shake = Math.max(G.shake, 2); burst(f.x - S.cam, f.y, 10, ['#ff5a36', '#ff9f1c', '#ffd23f']);
            const c = Math.floor(f.x / T), r = rowAt(f.y + 3);
            if (ch(c, r) === '=') hitPlank(c, r);
            splash(f.x, F() - r * T);
            continue;
          }
          if (Math.abs(f.x - boy.x) < HW + 3 && f.y > boy.y - BH && f.y < boy.y) { f.dead = true; burst(f.x - S.cam, f.y, 8, ['#ff9f1c', '#ffd23f']); hurt(f.x); }
          else if (f.small && solidAt(f.x, f.y)) { f.dead = true; burst(f.x - S.cam, f.y, 5, ['#ff9f1c', '#ffd23f']); }
        }
        S.fire = S.fire.filter(f => !f.dead && f.y < fy + 60 && f.x > S.cam - 20 && f.x < S.cam + G.W + 20);
        for (const p of S.parts) { p.vy += (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
        S.parts = S.parts.filter(p => p.life > 0);
        for (const f of S.floats) { f.y -= 10 * dt; f.life -= dt; }
        S.floats = S.floats.filter(f => f.life > 0);
        for (const b of S.bubbles) b.life -= dt;
        S.bubbles = S.bubbles.filter(b => b.life > 0);
      },

      draw(ctx) {
        const W2 = G.W / 2, H2 = Math.ceil(G.H / 2), fy = F();
        if (!wb || wb.width !== W2 || wb.height !== H2) wb = G.makeCanvas(W2, H2);
        const main = G.ctx;
        G.ctx = wb.getContext('2d');
        G.ctx.imageSmoothingEnabled = false;
        drawBg(W2, H2);
        G.ctx = main;
        ctx.drawImage(wb, 0, 0, W2 * 2, H2 * 2);

        drawDoor();
        for (const h of hearts) {
          if (h.got) continue;
          const x = Math.round(h.x - S.cam), y = fy - (h.r - 1) * T - T / 2 + Math.round(Math.sin(G.t * 3 + h.x) * 2);
          G.draw(G.SPR.heartS, x - 5, y - 4, 2);
        }
        drawCage(false);
        if (girl.mode === 'cage' || girl.mode === 'free') drawGirl();
        drawCage(true);
        drawDragon();
        if (girl.mode === 'boss' || girl.mode === 'fall') drawGirl();
        for (const f of foes) drawFoe(f);
        // 火雨的落点标记：地上一闪一闪的红圈，快砸下来时闪得更快
        for (const m of S.marks) {
          if (Math.floor(G.t * (m.t < 0.35 ? 16 : 6)) % 2) continue;
          const x = Math.round(m.x - S.cam);
          G.rect(x - 7, fy - 2, 14, 2, '#ff4d6d'); G.rect(x - 5, fy - 4, 10, 2, '#ff4d6d'); G.rect(x - 1, fy - 12, 2, 6, '#ff4d6d');
        }
        for (const f of S.fire) {
          const x = f.x - S.cam, fl = Math.floor(G.t * 20) % 2, r = f.small ? 3 : f.fall ? 5 : 4;
          if (f.fall) { G.rect(x - 2, f.y - 14, 4, 10, '#ff9f1c'); G.rect(x - 1, f.y - 20, 2, 8, '#ffd23f'); }
          G.circle(x, f.y, r, '#ff5a36');
          G.circle(x, f.y, r - 1, fl ? '#ff9f1c' : '#ffb347');
          G.rect(x - 1, f.y - 1, 2, 2, '#fff6d0');
        }
        for (const b of S.bullets) {
          const x = b.x - S.cam;
          if (lv >= 3) G.draw(G.SPR.heartS, x - 2, b.y - 2);
          else if (lv === 2) { G.rect(x - 3, b.y - 1, 6, 2, '#ffffff'); G.rect(x - 1, b.y - 1, 3, 2, '#a8e4fa'); }
          else { G.rect(x - 1, b.y - 1, 3, 3, '#1b1433'); G.rect(x - 1, b.y - 1, 2, 2, '#c8c0d0'); }
        }
        drawBoy();
        for (const p of S.parts) {
          if (p.life < 0.15 && Math.floor(G.t * 20) % 2) continue;
          if (p.spr) G.draw(p.spr, p.x - (p.big ? 5 : 2), p.y - (p.big ? 5 : 2), p.big ? 2 : 1);
          else G.rect(p.x, p.y, p.s, p.s, p.c);
        }
        for (const f of S.floats) G.text(f.text, f.x, f.y, { color: f.c, align: 'center', shadow: '#1b1433' });
        for (const b of S.bubbles) {
          if (b.who === 'girl') UI.bubble(b.text, Math.min(G.W - 40, girl.x - S.cam - (girl.mode === 'boss' ? 6 : 0)), girl.y - (girl.mode === 'boss' ? 66 : 44));
          else { const [hx, hy] = headPos(); UI.bubble(b.text, Math.max(56, hx - S.cam), Math.max(48, hy - 22)); }
        }

        drawHud();
        const blink = Math.floor(G.t * 2.5) % 2 === 0;
        if (!['win', 'prompt', 'special', 'approach', 'lose'].includes(S.phase)) {
          const b = BTNS();
          UI.arrowBtn(b.L[0], b.L[1], -1, held('L'));
          UI.arrowBtn(b.R[0], b.R[1], 1, held('R'));
          jumpBtn(b.J[0], b.J[1], held('J'));
        }
        // 每层开头的标题
        if (S.phase === 'title') {
          const [tag, name] = TEXT.floors[floor], y = Math.round(G.H * 0.3);
          ctx.fillStyle = 'rgba(20,8,30,0.6)';
          ctx.fillRect(0, y - 8, G.W, 66);
          ART.logo(tag, y, '#ff4d6d', 3, '#ffb3c6');
          G.text(name, G.W / 2, y + 28, { color: '#ffffff', align: 'center', shadow: '#1b1433' });
          if (!BOSS) G.text(TEXT.summon, G.W / 2, y + 44, { color: '#c08ad8', align: 'center', shadow: '#1b1433' });
        }
        if (floor === 0 && S.phase === 'play' && S.pt < 5) {
          G.text(TEXT.help1, G.W / 2, 40, { color: '#ffffff', align: 'center', shadow: '#1b1433' });
          G.text(TEXT.help2, G.W / 2, 56, { color: '#ffffff', align: 'center', shadow: '#1b1433' });
        }
        if (S.phase === 'prompt') {
          ctx.fillStyle = 'rgba(20,8,30,0.45)';
          ctx.fillRect(0, 30, G.W, G.H - 30);
          const [x, y, w, h] = specialBtn(), off = blink ? 0 : 2;
          G.text(TEXT.ready, G.W / 2, y - 22, { color: '#ffd23f', align: 'center', shadow: '#1b1433', wave: true });
          G.box(x, y + 3, w, h, '#4a0a1e', '#1b1433');
          G.box(x, y + off, w, h, '#ff4d6d', '#1b1433');
          G.rect(x + 2, y + off + 1, w - 4, 1, '#ffb3c6');
          G.rect(x + 8, y + off + 8, 2, 5, '#3a1020'); G.rect(x + 16, y + off + 8, 2, 5, '#3a1020'); G.rect(x + 7, y + off + 7, 1, 2, '#3a1020'); G.rect(x + 18, y + off + 7, 1, 2, '#3a1020'); G.rect(x + 8, y + off + 13, 10, 2, '#ffffff');
          G.text(TEXT.button, x + w / 2 + 8, y + off + 9, { color: '#ffffff', align: 'center' });
        }
        if (S.phase === 'win' && S.pt > 3.5) {
          const drop = (t0, ty) => Math.round(-40 + (ty + 40) * G.ease.outBounce(G.clamp((S.pt - t0) / 0.8, 0, 1)));
          ART.logo('HAPPY', drop(3.5, 44), '#ff4d6d', 3, '#ffb3c6');
          ART.logo("VALENTINE'S", drop(3.75, 74), '#ffffff', 2, '#ffd1dc');
          if (S.pt > 4.6) G.text(TEXT.end, G.W / 2, 100, { color: '#ffb3c6', align: 'center', shadow: '#1b1433' });
          if (S.pt > 5.6 && blink) G.text(TEXT.restart, G.W / 2, G.H - 30, { color: '#ffffff', align: 'center', shadow: '#1b1433' });
        }
        if (S.phase === 'lose') {
          ctx.fillStyle = 'rgba(20,8,30,0.5)';
          ctx.fillRect(0, 30, G.W, G.H - 30);
          G.text(TEXT.lose, G.W / 2, Math.round(G.H * 0.38), { color: '#ffffff', align: 'center', shadow: '#1b1433' });
          if (S.pt > 1.2 && blink) G.text(TEXT.retry, G.W / 2, Math.round(G.H * 0.38) + 20, { color: '#ffd23f', align: 'center', shadow: '#1b1433' });
        }
      },

      down(x, y, id) {
        if (y < 30 && x > G.W - 72 && x < G.W - 50) { A.setMuted(!A.muted); return; }
        if (S.phase === 'prompt') {
          const [bx, by, bw, bh] = specialBtn();
          if (x >= bx - 6 && x < bx + bw + 6 && y >= by - 6 && y < by + bh + 8) useSpecial();
          return;
        }
        if (S.phase === 'lose' && S.pt > 1.2) { A.play('blip'); G.transition(() => G.Battle(floor)); return; }
        if (S.phase === 'win' && S.pt > 5.6) { A.play('coin'); G.transition(() => G.Intro()); return; }
        const k = hitBtn(x, y);
        if (k) { S.hold[id] = k; if (k === 'J') S.jumpBuf = 0.12; }
      },
      move(x, y, id) {
        // 手指滑到另一个方向键上也算
        if (S.hold[id] === 'L' || S.hold[id] === 'R') { const k = hitBtn(x, y); if (k === 'L' || k === 'R') S.hold[id] = k; }
      },
      up(x, y, id) { delete S.hold[id]; },
      _state: S,
      _dbg: { solidAt, foes, F },   // 自动测试用
    };
    return scene;
  };
})();
