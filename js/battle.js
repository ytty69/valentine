/* 闯城堡：横版闯关
   - 城堡一共 4 层：1F～3F 每层都有恶龙召唤出来的小怪，走到最右边的楼梯门就上楼；顶楼和恶龙对决
   - 操作：左下 ← →，右下「跳」；弹弓朝面向的方向自动射击，也可以跳起来踩扁小怪
   - 掉进岩浆坑：扣 10 点生命，回到掉下去之前站的地方
   - 顶楼：她被关在恶龙身后的笼子里。捡到了特殊道具（小恶魔发箍）时，恶龙只剩 1/10 血会暂停提示使用 →
     她在笼子里变身、从背后偷袭恶龙，打掉当前血量的 8 成 → 恶龙晕倒，他边靠近边射击完成击杀
   - 打赢：两人抱在一起；被打倒：选「这层重来」（带着进这层时的血量）或「从一层重来」（满血）
   场景画在一半分辨率的画布上再放大；角色、小怪、恶龙、子弹、文字画在原分辨率上
   调试：?battle=0～3 直接从某一层开始 */
(function () {
  // ================= 文字和数值都在这里 =================
  const TEXT = {
    floors: [['1F', '城堡一层'], ['2F', '城堡二层'], ['3F', '城堡三层'], ['TOP', '恶龙的顶楼']],
    summon: '恶龙召唤了手下！',
    flush: '躲着也没用！',
    help1: '←→ 移动，「跳」键跳起来',
    help2: '弹弓自动射击，也能踩扁小怪',
    stairs: '上楼！',
    bossHi: '居然闯到这里来了！',
    girlHi: '老公！我在这里！',
    ready: '可以使用特殊道具了！',
    button: '使用 小恶魔发箍',
    girlPower: '敢打我老公？！\n看招！',
    stunned: '恶龙晕倒了！',
    charge: '趁现在！冲啊！',
    win: '恶龙被打败啦！',
    // 通关后：在城堡里找宝箱
    thanks: '老公最棒了！',
    explore: '恶龙的城堡里\n好像藏着宝箱\n去找找看吧！',
    chests: {
      glasses: '发现一副墨镜！\n戴上试试~',
      flowers: '发现一束玫瑰花！\n送给老婆大人~',
      key: '发现一把车钥匙！',
    },
    chestSay: { glasses: '好帅呀！', flowers: '真好看！' },
    allFound: '宝箱都找到啦！\n回家吧~',
    exit: '出口',
    chestCount: '宝箱',
    // 隐藏结局：顶楼连续死两次后，第三次开局她献祭自己变成天使保护他
    angelSay: '老公，这次换我保护你',
    skill: '隐藏技能「献祭」',
    noSpecial: '特殊道具失效了…',
    shieldTip: ['天使护罩', '挡住火焰，弹开小怪'],
    // 隐藏结局里恶龙的台词：发现攻击都没用
    angelHi: '又来送死吗？',
    fireBlocked: '什么？！\n我的火焰没用了？！',
    angelFlush: '可恶的护罩！',
    impBlocked: '连小鬼也没用？！',
    farewell: '老公，要好好的哦',
    cry: '老婆……',
    lose: '被打倒了…',
    retry: '这层重来',
    restart: '从一层重来',
    jump: '跳',
  };
  const DRAGON_HP = 4800;
  // 顶楼的宝箱：x、站在第几层（0 地面 / 3 木台子）
  const CHESTS = [{ id: 'glasses', x: 64, r: 3 }, { id: 'key', x: 176, r: 3 }, { id: 'flowers', x: 284, r: 0 }];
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
      '                 ===  b         ====    b     b       ',
      '      b                     b             b           ',
      '        g         r   g   r    g  g  #   r    g  g  D ',
      '############  #############   #############  #########',
    ],
    [
      '            b           b  h                b               ',
      '        b                 ===           ===    b            ',
      '                   ===           b                  b       ',
      '     g        g r       ##  r g  gr    g  g #  r     g g D  ',
      '##########  ######     #############  ############  ########',
    ],
    [
      '                          b           h           b             ',
      '            b                 b      ===             b          ',
      '        b           ===                         ===             ',
      '     r g     rg  #       ##  r g      r g   r          g r##r D ',
      '########   ########     ########   ############     ############',
    ],
  ];
  // 顶楼比一屏宽，镜头跟着他走
  const BOSS_ROWS = [
    '                    ',
    '   ==     ==    ==  ',
    '                    ',
    '                    ',
    '####################',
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

  G.Battle = function (floor = 0, hp, opt = {}) {
    const A = G.audio, ART = G.ART, P = ART.sprites(), UI = G.UI, GAME = G.GAME;
    const BOSS = floor >= 3, rows = BOSS ? BOSS_ROWS : LEVELS[floor], NR = rows.length;
    const COLS = Math.max(...rows.map(r => r.length)), LW = COLS * T, pal = PAL[Math.min(floor, 3)];
    const F = () => 2 * Math.round((G.H - 66) / 2);   // 地面的 y（他脚踩的地方）
    const lv = Math.max(1, GAME.weapon);
    const hpIn = hp == null ? G.maxHp() : hp;
    const D = UI.dialogBox();
    const ANGEL = BOSS && (GAME.bossDeaths || 0) >= 2;   // 顶楼已经连续死了两次   // 进这一层时的血量：死了从这一层重来时用

    // ---------- 地形 ----------
    const ch = (c, r) => {
      if (c < 0 || c >= COLS) return '#';
      if (r < 0) return /[#=]/.test(ch(c, 0)) ? '#' : ' ';
      const row = rows[NR - 1 - r];
      return row ? (row[c] || ' ') : ' ';
    };
    const solid = (c, r) => /[#=]/.test(ch(c, r));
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
      camp: 0, wave: null,
    };
    const boy = S.boy, dr = S.dragon, girl = S.girl;
    boy.y = F();
    S.lastF = F();
    for (const f of foes) f.y = F() - (f.y0 - 1) * T - (f.k === 'b' ? T / 2 : 0);
    const cageX = () => LW - 18;
    if (BOSS) { boy.x = 40; S.cam = 0; S.dx = LW - 96; dr.x = S.dx; dr.y = F() - 70; girl.x = cageX(); girl.y = F(); }

    let wb = null, sky = null, skyKey = '';
    const part = o => S.parts.push(Object.assign({ vx: 0, vy: 0, g: 0, s: 2 }, o));
    const float = (text, x, y, c = '#ffffff', life = 1.4) => S.floats.push({ text, x, y, c, life });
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
      boy.inv = 1;
      if (knock) { boy.vx = Math.sign(boy.x - srcX || 1) * 130; boy.vy = -170; }
      A.play('hurt');
      G.shake = 4;
      burst(boy.x - S.cam, boy.y - 18, 10, ['#ff5a36', '#ffd23f', '#ffffff']);
      if (boy.hp <= 0) { boy.hp = 0; setPhase('lose'); if (BOSS) GAME.bossDeaths = (GAME.bossDeaths || 0) + 1; S.fire = []; A.stopBgm(); A.play('thud'); }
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
      const [mx, my] = mouthPos(), angry = dr.hp < DRAGON_HP * 0.7, fy = F();
      const fire = (y, vx, vy = 0, g = 0) => S.fire.push({ x: mx, y, vx, vy, g });
      // 他一直躲在台子底下：恶龙吐一串贴地滚的火球，台子下面跳不起来，只能出来躲
      if (S.camp > 1) {
        S.camp = 0;
        A.play('roar');
        say(ANGEL ? TEXT.angelFlush : TEXT.flush, 'dragon', 1.6);
        S.wave = { n: angry ? 4 : 3, t: 0.5 };
        dr.cd = 2;
        return;
      }
      dr.n++;
      const kind = dr.n % 3;   // 0 地面火球  1 火雨  2 召唤小鬼（生气后，否则火雨）
      if (kind === 2 && angry && foes.filter(f => !f.dead).length < 3) {
        // 召唤两只小鬼
        A.play('roar');
        float(TEXT.summon, G.W / 2, 64, '#c08ad8');
        S.summonT = S.t;   // 刚召唤完先别说「连小鬼也没用」，留两秒
        for (const x of [S.cam + G.W * 0.25, S.cam + G.W * 0.55]) {
          const f = Object.assign({ k: 'g', x, y: fy - 60, x0: x, vx: 0, vy: 0, dir: -1, active: true, dead: false, cd: 2, ph: 0, hit: 0 }, FOES.g);
          foes.push(f);
          poof(x - S.cam, fy - 66);
        }
        dr.cd = 1.6;
        return;
      }
      if (kind === 1) {
        // 火雨：先在地上标出落点（一闪一闪），过一会儿火球从天上砸下来——看到标记就躲开
        const x0 = Math.max(12, S.cam + 8), x1 = Math.min(LW - 12, S.cam + G.W - 8);
        const xs = [G.clamp(boy.x, x0, x1)], n = angry ? 5 : 4;
        for (let tries = 0; xs.length < n && tries < 40; tries++) { const x = G.rand(x0, x1); if (xs.every(o => Math.abs(o - x) > 28)) xs.push(x); }
        for (const x of xs) S.marks.push({ x, t: 0.8 });
        A.play('rumble');
        dr.cd = angry ? 1.6 : 2;
        return;
      }
      A.play('fireball');
      // 吐一颗火球落到地上，再贴着地面滚过来：跳过去
      const fd = dr.flip ? 1 : -1;   // 恶龙朝哪边，火球就往哪边滚
      fire(my, 60 * fd, 40, 500);
      S.fire[S.fire.length - 1].roll = true;
      S.fire[S.fire.length - 1].dir = fd;
      // 生气后：再朝他慢慢飞一颗
      if (angry) { const a = Math.atan2(boy.y - 18 - my, boy.x - mx); fire(my, Math.cos(a) * 80, Math.sin(a) * 80); }
      dr.cd = angry ? 1.3 : 1.7;
    }
    function damage(n) {
      if (S.phase !== 'fight') return;
      dr.hp = Math.max(0, dr.hp - n);
      if (S.t - (dr.flashT || -9) > 0.25) { dr.hit = 0.05; dr.flashT = S.t; }   // 被打中时闪白，最多每 0.25 秒闪一下
      if ((S.hitSfx -= 1) <= 0) { A.play('hit'); S.hitSfx = 2; }
      if (GAME.special && !ANGEL && !S.specialUsed && dr.hp <= DRAGON_HP * 0.1) {
        setPhase('prompt');
        A.play('sparkle');
        S.fire = [];
        return;
      }
      if (dr.hp <= 0) win();
    }
    function win() {
      GAME.bossDeaths = 0;
      setPhase(ANGEL ? 'farewell' : 'win');
      A.play('boom');
      if (ANGEL) A.stopBgm(); else A.startBgm('love');
      G.flash = 0.6;
      G.shake = 5;
      S.fire = [];
      for (const f of foes) if (!f.dead) { f.dead = true; poof(f.x - S.cam, f.y - 6); }
      float(TEXT.win, G.W / 2, 70, '#ffd23f');
    }
    // ---------- 通关后：在城堡里找宝箱，她跟在他身后 ----------
    function startExplore() {
      setPhase('explore');
      girl.ang = 0; boy.lean = 0; boy.vx = 0; girl.flip = false;
      S.chests = CHESTS.map(c => Object.assign({ open: false, popT: -9 }, c));
      D.open(TEXT.explore);
    }
    function openChest(c) {
      c.open = true; c.popT = S.t;
      A.play('coin'); G.flash = 0.2;
      const cy = F() - c.r * T;
      burst(c.x - S.cam, cy - 8, 16, ['#ffd23f', '#fff6d0', '#ffffff', '#ff8fb3'], 60);
      if (c.id === 'glasses') GAME.shades = true;
      if (c.id === 'flowers') GAME.flowers = true;
      if (c.id === 'key') GAME.carKey = true;
      D.open(TEXT.chests[c.id]);
      S.afterSay = TEXT.chestSay[c.id] || null;   // 对话框关掉后她再说
      if (S.chests.every(o => o.open)) { D.open(TEXT.allFound); S.exit = true; }
    }
    function followGirl(dt) {
      // 她走到他身后一点的位置；他跳上台子时，她也跟着跳上去
      const stand = x => solidAt(x, boy.y + 1);
      let tx = G.clamp(boy.x - boy.face * 16, 10, LW - 10);
      if (!stand(tx)) tx = stand(boy.x - boy.face * 9) ? boy.x - boy.face * 9 : stand(boy.x + boy.face * 9) ? boy.x + boy.face * 9 : boy.x;
      if (girl.hop) {
        const h = girl.hop, k = Math.min(1, (h.t += dt) / 0.45);
        girl.x = h.x0 + (h.x1 - h.x0) * k;
        girl.y = h.y0 + (h.y1 - h.y0) * k - Math.sin(k * Math.PI) * 22;
        girl.walking = false;
        if (k >= 1) girl.hop = null;
        return;
      }
      if (!boy.ground) { girl.walking = false; return; }
      if (Math.abs(boy.y - girl.y) > 2) { girl.hop = { t: 0, x0: girl.x, y0: girl.y, x1: tx, y1: boy.y }; girl.flip = tx < girl.x; A.play('jump'); return; }
      const dx = tx - girl.x, step = Math.sign(dx) * Math.min(Math.abs(dx), Math.min(RUN * 1.05, Math.abs(dx) * 5) * dt);
      girl.x += step;
      girl.walking = Math.abs(step) > 0.15;
      girl.flip = girl.walking ? step < 0 : boy.face < 0;
      girl.y = boy.y;
    }

    // 被打倒后的两个按钮：这层重来 / 从一层重来（在一层时只有一个）
    const loseBtns = () => {
      const w = 72, h = 20, y = Math.round(G.H * 0.38) + 22, gap = 8;
      const list = floor === 0 ? [[TEXT.retry, () => G.Battle(0)]] : [[TEXT.retry, () => G.Battle(floor, hpIn)], [TEXT.restart, () => G.Battle(0)]];
      const x0 = Math.round((G.W - (list.length * w + (list.length - 1) * gap)) / 2);
      return list.map(([label, go], i) => ({ label, go, r: [x0 + i * (w + gap), y, w, h] }));
    };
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
    const controls = () => !['title', 'prompt', 'special', 'approach', 'win', 'lose', 'clear', 'bossIntro', 'sacrifice', 'farewell'].includes(S.phase);

    // ---------- 画背景（半分辨率） ----------
    function drawBg(W2, H2) {
      const cam2 = Math.floor(S.cam / 2), fy2 = F() / 2;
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
            G.rect(x, y, T / 2, 4, '#5a3d2b'); G.rect(x, y, T / 2, 1, '#c08a5a'); G.rect(x, y + 1, T / 2, 2, '#8a5a3c');
            G.rect(x + 3, y + 1, 1, 2, '#5a3d2b');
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
    function drawChests() {
      const fy = F(), blink = Math.floor(G.t * 2.5) % 2;
      for (const c of S.chests) {
        const x = Math.round(c.x - S.cam), y = fy - c.r * T;
        G.rect(x - 9, y - 12, 18, 12, '#5a3826'); G.rect(x - 8, y - 11, 16, 11, c.open ? '#6e4630' : '#a06a46');
        G.rect(x - 9, y - 7, 18, 2, '#ffd23f'); G.rect(x - 2, y - 9, 4, 5, '#ffd23f'); G.rect(x - 1, y - 8, 2, 2, '#5a3826');
        if (c.open) {
          G.rect(x - 9, y - 19, 18, 7, '#5a3826'); G.rect(x - 8, y - 18, 16, 5, '#a06a46'); G.rect(x - 9, y - 13, 18, 1, '#ffd23f');
          // 拿到的东西从箱子里飘上来
          const k = (S.t - c.popT) / 1.4;
          if (k < 1) drawItem(c.id, x, y - 24 - k * 18);
        } else if (blink) { G.rect(x, y - 24, 1, 7, '#ffd23f'); G.rect(x - 3, y - 21, 7, 1, '#ffd23f'); G.rect(x - 1, y - 22, 3, 3, '#fff6d0'); }
      }
      if (S.exit) {
        // 左边的出口：一闪一闪的箭头
        const x = Math.round(12 - S.cam), on = Math.floor(G.t * 3) % 2;
        G.text(TEXT.exit, x + 2, fy - 50, { color: '#ffd23f', shadow: '#1b1433' });
        for (let j = 0; j < 7; j++) G.rect(x + j + (on ? 0 : 2), fy - 30 - j, 1, j * 2 + 1, '#ffd23f');
        G.rect(x + 7 + (on ? 0 : 2), fy - 32, 8, 5, '#ffd23f');
      }
    }
    function drawItem(id, x, y) {
      x = Math.round(x); y = Math.round(y);
      if (id === 'glasses') {
        G.rect(x - 9, y - 3, 8, 5, '#14101e'); G.rect(x + 1, y - 3, 8, 5, '#14101e'); G.rect(x - 1, y - 3, 2, 1, '#14101e');
        G.rect(x - 8, y - 2, 2, 1, '#7aa8ff'); G.rect(x + 2, y - 2, 2, 1, '#7aa8ff');
      } else if (id === 'flowers') {
        G.rect(x - 1, y + 2, 2, 6, '#3a8a3a'); G.rect(x - 4, y, 8, 3, '#fff0f5'); G.rect(x - 3, y + 3, 6, 2, '#ffd1dc');
        G.rect(x - 6, y - 5, 4, 4, '#ff4d6d'); G.rect(x - 1, y - 7, 4, 4, '#e8174a'); G.rect(x + 3, y - 4, 4, 4, '#ff8fb3'); G.rect(x - 2, y - 2, 4, 3, '#ffb3c6');
      } else {
        G.circle(x - 4, y, 4, '#ffd23f'); G.circle(x - 4, y, 2, '#1b1433');
        G.rect(x, y - 1, 9, 2, '#ffd23f'); G.rect(x + 5, y + 1, 2, 3, '#ffd23f'); G.rect(x + 8, y + 1, 1, 2, '#ffd23f');
      }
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
      if (girl.mode === 'gone') return;
      if (girl.mode === 'angel') {
        const r = 22 + Math.sin(S.t * 4) * 2;
        G.circle(x, girl.y - 22, r, 'rgba(255,246,208,0.16)');
        G.circle(x, girl.y - 22, r * 0.7, 'rgba(255,255,255,0.18)');
        const fade = S.phase === 'farewell' && S.pt > 4.4 && Math.floor(S.pt * (S.pt > 5 ? 16 : 8)) % 2;
        ART.drawHero(P.girlAngel, x, girl.y, { flip: girl.flip, white: !!fade });
        return;
      }
      // 献祭前：她在笼子里发光
      if (girl.mode === 'cage' && S.phase === 'sacrifice') {
        const k = Math.min(1, S.pt / 2.4), r = 10 + k * 18 + Math.sin(S.t * 8) * 2;
        G.circle(x, girl.y - 20, r, 'rgba(255,246,208,' + (0.12 + k * 0.2).toFixed(2) + ')');
      }
      const shake = girl.mode === 'cage' && S.phase === 'fight' && Math.floor(S.t * 2) % 3 === 0 ? -2 : 0;
      ART.drawHero(P.girl, x, girl.y + shake, { ang: girl.ang || 0, flip: girl.flip, walk: girl.walking, flowers: GAME.flowers });
    }
    function drawBoy() {
      const lose = S.phase === 'lose';
      if (boy.inv > 0 && !lose && Math.floor(S.t * 16) % 2) return;
      const x = Math.round(boy.x) - S.cam, lean = boy.lean || 0, walking = Math.abs(boy.vx) > 10 && boy.ground;
      ART.drawHero(P.boy, x + lean * 4, boy.y, { ang: lose ? -1.45 : 0.14 * lean, walk: walking || S.phase === 'approach', flip: boy.face < 0, shades: GAME.shades, rose: S.holdRose, tears: S.phase === 'farewell' && S.pt > 6.6 });
      // 天使的护罩：半透明的光罩，边上一圈闪闪的光点
      if (S.shield) {
        const cx = Math.round(x), cy = Math.round(boy.y - 16);
        G.circle(cx, cy, 26, 'rgba(255,209,220,0.16)');
        for (let k = 0; k < 24; k++) {
          const a = k / 24 * Math.PI * 2 + S.t * 0.8, on = (k + Math.floor(S.t * 8)) % 4 === 0;
          G.rect(Math.round(cx + Math.cos(a) * 26) - 1, Math.round(cy + Math.sin(a) * 26) - 1, 2, 2, on ? '#ffffff' : 'rgba(255,179,198,0.7)');
        }
      }
      if (S.flower) ART.rose(S.flower.x - S.cam, S.flower.y);
      if (lose || S.phase === 'win' || S.phase === 'explore' || S.phase === 'farewell') return;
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
      if (S.phase === 'explore') {
        G.text(TEXT.chestCount + ' ' + S.chests.filter(c => c.open).length + '/' + S.chests.length, 5, 4, { color: '#ffd23f' });
      } else if (BOSS) {
        G.text('恶龙', 5, 4, { color: '#ffb3c6' });
        const bx = 34, bw = G.W - 42, k = dr.hp / DRAGON_HP;
        G.rect(bx - 1, 5, bw + 2, 9, '#ffffff');
        G.rect(bx, 6, bw, 7, '#3a1020');
        G.rect(bx, 6, Math.round(bw * k), 7, k < 0.1 ? '#ffd23f' : '#e23b4b');
        G.rect(bx, 6, Math.round(bw * k), 2, k < 0.1 ? '#fff6d0' : '#ff8a96');
        if (GAME.special && !ANGEL && !S.specialUsed) G.rect(bx + Math.round(bw * 0.1), 4, 1, 11, '#ffd23f');
      } else {
        const [tag, name] = TEXT.floors[floor];
        G.text(tag + ' ' + name, 5, 4, { color: '#ffb3c6' });
      }
      UI.hearts(5, 19, Math.max(0, boy.hp), G.maxHp());
      G.text('弹弓Lv' + lv, G.W - 6, 18, { color: '#ffd23f', align: 'right' });
      G.draw(A.muted ? G.SPR.soundOff : G.SPR.soundOn, G.W - 66, 19);
    }

    A.startBgm(ANGEL ? 'sorrow' : 'battle');   // 隐藏结局用悲伤一点的战斗曲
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
        D.update(dt);
        boy.inv = Math.max(0, boy.inv - dt);
        dr.hit = Math.max(0, dr.hit - dt);
        S.jumpBuf -= dt;
        S.flash = (S.flash || 0) - dt;

        if (S.phase === 'title' && S.pt > 1.6) {
          if (BOSS) setPhase('bossIntro');
          else setPhase('play');
        }
        if (S.phase === 'bossIntro') {
          // 0~1.2 秒镜头移到右边 → 恶龙说话 → 她喊 → 4.4 秒起镜头移回他 → 开打
          if (S.pt > 1.2 && !S.saidHi) { S.saidHi = true; say(ANGEL ? TEXT.angelHi : TEXT.bossHi, 'dragon', 1.6); A.play('roar'); }
          if (S.pt > 2.8 && !S.saidGirlHi && !ANGEL) { S.saidGirlHi = true;   // 隐藏结局里她不说这句，直接献祭
          say(TEXT.girlHi, 'girl', 1.4); }
          if (ANGEL && S.pt > 2.5) setPhase('sacrifice');   // 恶龙说完就接着献祭（镜头不移回去）
          else if (S.pt > 5.4) setPhase('fight');
        }

        // ---- 他：左右走、跳、重力 ----
        if (controls() || ['title', 'bossIntro', 'sacrifice'].includes(S.phase)) {
          const can = controls() && !D.cur;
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
            if (boy.hp <= 0) { boy.hp = 0; setPhase('lose'); if (BOSS) GAME.bossDeaths = (GAME.bossDeaths || 0) + 1; A.stopBgm(); A.play('thud'); }
            else { const s = S.safe || { x: T * 1.5, y: fy }; boy.x = s.x - boy.face * 10; boy.y = s.y; boy.vx = 0; boy.vy = 0; boy.inv = 1.3; }
          }
          if (can && S.phase !== 'explore' && (boy.shot -= dt) <= 0) { boy.shot = WEAPON[lv][0]; shoot(); }
        }

        // ---- 镜头 ----
        S.cam = G.clamp(Math.round(boy.x) - Math.round(G.W * 0.4), 0, Math.max(0, LW - G.W));   // 和他的位置一起取整，人物不会左右晃
        if (BOSS) {
          // 战斗时跟着他；开场和结局停在最右边（恶龙和笼子那边）
          const follow = G.clamp(Math.round(boy.x) - Math.round(G.W * 0.35), 0, LW - G.W), end = LW - G.W;
          if (S.phase === 'title') S.cam = follow;
          else if (S.phase === 'bossIntro') {
            const p = S.pt, k = p < 1.2 ? p / 1.2 : p < 4.4 ? 1 : Math.max(0, 1 - (p - 4.4) / 1);
            S.cam = follow + (end - follow) * G.ease.inOut(k);
          } else {
            const tgt = S.phase === 'sacrifice' && S.pt <= 3.2 ? end : follow;   // 献祭的前 3 秒看着她，其余时候跟着他
            // 从上一帧的镜头位置慢慢移过去（上面那行每帧都会把镜头重置到他身上，所以要单独记住）
            if (S.camB == null) S.camB = tgt;
            if (S.phase === 'sacrifice') S.camB += (tgt - S.camB) * Math.min(1, dt * 4);   // 献祭时镜头慢慢平移
            else S.camB = tgt;                                                               // 其他时候直接跟着他（缓动会让他一抖一抖）
            S.cam = S.camB;
          }
          if (S.phase === 'title' || S.phase === 'bossIntro') S.camB = S.cam;
        }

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
            const near = Math.abs(boy.x - f.x) < 100;
            f.x0 += (near ? Math.sign(boy.x - f.x0) * 50 : 0) * dt;
            f.dive = G.clamp((f.dive || 0) + (near ? 1 : -1) * dt * 1.2, 0, 1);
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
            if (f.k === 'g' && f.ground && f.jcd <= 0 && Math.abs(boy.x - f.x) < 80 && Math.abs(boy.y - f.y) < 40) {
              f.jcd = 1 + Math.random() * 0.5;
              f.dir = Math.sign(boy.x - f.x) || 1;
              f.vy = -250;
              f.leap = 0.5;
            }
            if (f.leap > 0) { f.leap -= dt; moveX(f, f.dir * 55 * dt, f.hw, f.h); }
            if (f.knock > 0) { f.knock -= dt; moveX(f, f.kdir * 150 * dt, f.hw, f.h); }   // 被护罩弹开
            // 红小鬼：朝他扔火球
            if (f.k === 'r' && (f.cd -= dt) <= 0 && Math.abs(boy.x - f.x) < 130) {
              f.cd = 1.3 + Math.random() * 0.4;
              f.dir = Math.sign(boy.x - f.x) || 1;
              // 瞄准他现在站的位置扔（飞行约 0.85 秒）
              S.fire.push({ x: f.x, y: f.y - 12, vx: G.clamp((boy.x - f.x) / 0.85, -120, 120), vy: -110, g: 260, small: true });
              A.play('fireball');
            }
          }
          // 天使的护罩：小怪一碰到就被弹开，伤不到他
          if (S.shield) {
            const dx = f.x - boy.x, dy = (f.y - f.h / 2) - (boy.y - 16);
            if (Math.hypot(dx, dy) < 28 + f.hw) {
              const s = Math.sign(dx) || 1;
              if (f.k === 'b') { f.x0 += s * 40; f.dive = 0; }
              else { f.kdir = s; f.knock = 0.35; f.leap = 0; f.vy = -180; f.jcd = 1.2; }
              if (!S.saidImp && S.phase === 'fight' && S.t - (S.summonT || 0) > 2.2) { S.saidImp = true; say(TEXT.impBlocked, 'dragon', 1.8); }
              if (!f.bounceT || S.t - f.bounceT > 0.3) { f.bounceT = S.t; A.play('blip'); burst(f.x - S.cam, f.y - f.h / 2, 8, ['#ffffff', '#ffd1dc', '#ff8fb3']); }
              continue;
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
            boy.hp += 10;   // 生命没有上限：满血时吃到爱心也会多一颗心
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
          if (S.phase === 'fight' || S.phase === 'bossIntro' || S.phase === 'title' || S.phase === 'sacrifice') {
            S.ft += dt;
            // 恶龙一直在右上方的空中盘旋，不会撞到他；他的弹弓会自动瞄准它
            // 恶龙飞在他的右前方，跟着他慢慢挪
            if (S.phase === 'fight') S.dx += (G.clamp(boy.x + 72, 120, LW - 96) - S.dx) * Math.min(1, dt * 0.9);
            dr.x = S.dx + Math.sin(S.ft * 0.5) * 16;
            dr.y = Math.max(78, fy - 112 + Math.sin(S.ft * 1.3) * 8);
            // 他跑到恶龙身后（右边、笼子那边）时，恶龙转身朝着他
            if (S.phase === 'fight') { if (boy.x > dr.x + 14) dr.flip = true; else if (boy.x < dr.x - 14) dr.flip = false; }
            else dr.flip = false;
          }
          if (S.phase === 'fight') {
            if ((dr.cd -= dt) <= 0) dragonAttack();
            // 他是不是躲在台子底下
            const c = Math.floor(boy.x / T), under = boy.ground && rowAt(boy.y + 1) <= 0 && [1, 2, 3, 4].some(r => solid(c, r));
            S.camp = under ? S.camp + dt : Math.max(0, S.camp - dt * 0.5);
            if (S.wave && (S.wave.t -= dt) <= 0) {
              const [mx, my] = mouthPos();
              const fd = dr.flip ? 1 : -1;
              S.fire.push({ x: mx, y: my, vx: 60 * fd, vy: 40, g: 500, roll: true, dir: fd });
              A.play('fireball');
              S.wave.t = 0.35;
              if (--S.wave.n <= 0) S.wave = null;
            }
          }
          // ---- 隐藏技能：献祭 ----
          if (S.phase === 'sacrifice') {
            const p = S.pt;
            if (p > 0.2 && !S.saidAngel) { S.saidAngel = true; say(TEXT.angelSay, 'girl', 2.2); A.play('glow'); }
            if (p > 2.4 && girl.mode === 'cage') {
              girl.mode = 'angel'; S.cage = false; G.flash = 0.6; G.shake = 3; A.play('shatter'); A.play('angel');
              burst(cageX() - S.cam, fy - 24, 36, ['#ffffff', '#fff6d0', '#ffd1dc', '#7a7088'], 90);
              float(TEXT.skill, G.W / 2, 70, '#fff6d0', 2.6);
            }
            if (p > 3.2 && !S.flew) { S.flew = true; A.play('whoosh'); }
            if (p > 3.4 && !S.saidNoSpecial) { S.saidNoSpecial = true; if (GAME.special) { float(TEXT.noSpecial, G.W / 2, 92, '#c8c0d0', 2.4); A.play('fail'); } }
            if (girl.mode === 'angel' && p > 3.2) {
              girl.x += (boy.x - girl.x) * Math.min(1, dt * 2.5);
              girl.y += (boy.y - 46 - girl.y) * Math.min(1, dt * 2.5);
            }
            if (p > 5.2) {
              S.shield = true; A.play('shield'); A.play('roar');
              burst(boy.x - S.cam, boy.y - 16, 24, ['#ffffff', '#ffd1dc', '#ff8fb3'], 70);
              float(TEXT.shieldTip[0], G.W / 2, 66, '#fff6d0', 3); float(TEXT.shieldTip[1], G.W / 2, 82, '#ffd1dc', 3);   // 说明护罩的作用
              setPhase('fight');
            }
          }
          // 天使在他头顶跟着飞
          if (girl.mode === 'angel' && S.phase === 'fight') {
            girl.x += (boy.x - girl.x) * Math.min(1, dt * 6);
            girl.y += (boy.y - 46 + Math.sin(S.t * 3) * 2 - girl.y) * Math.min(1, dt * 6);
          }
          // ---- 隐藏结局：打赢后她化成一朵花 ----
          if (S.phase === 'farewell') {
            const p = S.pt;
            if (!dr.gone && Math.random() < dt * 8) burst(dr.x - S.cam + G.rand(-36, 36), dr.y + G.rand(-30, 25), 10, ['#ff9f1c', '#ffd23f', '#ffffff', '#7a2a8a'], 70);
            if (p > 1.2 && !dr.gone) { dr.gone = true; burst(dr.x - S.cam, dr.y, 50, ['#ffffff', '#ffd23f', '#a64ab4', '#ff4d6d'], 110); A.play('boom'); G.flash = 0.5; }
            if (p > 1.4) S.shield = false;
            boy.vy = 0; boy.vx = 0; boy.y += (fy - boy.y) * Math.min(1, dt * 4);
            if (p > 1.4) boy.face = 1;
            if (girl.mode === 'angel' && p > 1.6) {
              // 落到他面前
              girl.x += (Math.min(boy.x + 22, LW - 12) - girl.x) * Math.min(1, dt * 2);
              girl.y += (fy - 6 + Math.sin(S.t * 3) * 2 - girl.y) * Math.min(1, dt * 2);
              girl.flip = true;
            }
            if (p > 2.6 && !S.saidBye) { S.saidBye = true; say(TEXT.farewell, 'girl', 2.4); }
            if (p > 5.4 && girl.mode === 'angel') {
              girl.mode = 'gone'; G.flash = 0.5; A.play('sparkle');
              burst(girl.x - S.cam, girl.y - 20, 30, ['#ffffff', '#fff6d0', '#ffd1dc', '#ff8fb3'], 70);
              S.flower = { x: girl.x, y: girl.y - 18, x0: girl.x, y0: girl.y - 18, t: 0 };
            }
            if (S.flower) {
              // 花飘落到他手里
              const f = S.flower, k = Math.min(1, (f.t += dt) / 1.2), hx = boy.x + 9, hy = fy - 9;
              f.x = f.x0 + (hx - f.x0) * k + Math.sin(f.t * 6) * 3 * (1 - k);
              f.y = f.y0 + (hy - f.y0) * k;
              if (k >= 1) { S.flower = null; S.holdRose = true; A.play('pop'); }
            }
            if (p > 7 && !S.saidCry) { S.saidCry = true; say(TEXT.cry, 'boy', 2.2); }
            if (p > 10 && !S.going) { S.going = true; G.transition(() => G.Journey({ walk: true })); }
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
          // ---- 找宝箱 ----
          if (S.phase === 'explore') {
            followGirl(dt);
            if (S.afterSay && !D.cur) { say(S.afterSay, 'girl', 1.8); S.afterSay = null; }
            if (!D.cur) for (const c of S.chests) {
              if (!c.open && boy.ground && Math.abs(boy.x - c.x) < 12 && Math.abs(boy.y - (fy - c.r * T)) < 3) openChest(c);
            }
            if (S.exit && !D.cur && boy.x < 24 && !S.going) { S.going = true; A.play('coin'); G.transition(() => G.Journey({ drive: true })); }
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
              if (p > 4.4 && !S.saidThanks) { S.saidThanks = true; say(TEXT.thanks, 'girl', 1.8); }
              if (p > 6.6) startExplore();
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
        for (const f of S.fire) {
          f.vy += (f.g || 0) * dt; f.x += f.vx * dt; f.y += f.vy * dt;
          if (f.roll && f.y >= fy - 6) { f.y = fy - 6; f.vy = 0; f.g = 0; f.vx = 130 * (f.dir || -1); f.roll = false; f.rolling = true; burst(f.x - S.cam, fy - 4, 5, ['#ff9f1c', '#ffd23f']); }
          if (f.fall && solidAt(f.x, f.y + 3)) { f.dead = true; G.shake = Math.max(G.shake, 2); burst(f.x - S.cam, f.y, 10, ['#ff5a36', '#ff9f1c', '#ffd23f']); continue; }
          if (S.shield && Math.hypot(f.x - boy.x, f.y - (boy.y - 16)) < 28) {
            f.dead = true; burst(f.x - S.cam, f.y, 8, ['#ffffff', '#ffd1dc', '#ff8fb3']);
            if ((S.shieldSfx = (S.shieldSfx || 0) + 1) % 2) A.play('blip');
            if (!S.saidBlocked && S.phase === 'fight') { S.saidBlocked = true; say(TEXT.fireBlocked, 'dragon', 2); }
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
        // 镜头取整：人物和背景都按整像素移动，不会一抖一抖；背景是半分辨率，多画一列再错开 0~1 像素
        const camF = S.cam;
        S.cam = Math.round(camF);
        const W2 = G.W / 2 + 1, H2 = Math.ceil(G.H / 2), fy = F();
        if (!wb || wb.width !== W2 || wb.height !== H2) wb = G.makeCanvas(W2, H2);
        const main = G.ctx;
        G.ctx = wb.getContext('2d');
        G.ctx.imageSmoothingEnabled = false;
        drawBg(W2, H2);
        G.ctx = main;
        ctx.drawImage(wb, -(S.cam - Math.floor(S.cam / 2) * 2), 0, W2 * 2, H2 * 2);

        drawDoor();
        for (const h of hearts) {
          if (h.got) continue;
          const x = Math.round(h.x - S.cam), y = fy - (h.r - 1) * T - T / 2 + Math.round(Math.sin(G.t * 3 + h.x) * 2);
          G.draw(G.SPR.heartS, x - 5, y - 4, 2);
        }
        drawCage(false);
        if (girl.mode === 'cage' || girl.mode === 'free') drawGirl();
        drawCage(true);
        if (S.chests) drawChests();
        drawDragon();
        if (girl.mode === 'boss' || girl.mode === 'fall' || girl.mode === 'angel') drawGirl();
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
          if (b.who === 'boy') UI.bubble(b.text, Math.round(boy.x) - S.cam, boy.y - 44);
          else if (b.who === 'girl') UI.bubble(b.text, Math.min(G.W - 40, girl.x - S.cam - (girl.mode === 'boss' ? 6 : 0)), girl.y - (girl.mode === 'boss' ? 66 : 44));
          else {
            // 恶龙的气泡：不要顶到最上面的血条栏（栏高 30）
            const [hx, hy] = headPos(), top = 30 + 4 + UI.wrap(b.text, 140).length * 14 + 6 + 6;
            UI.bubble(b.text, Math.max(56, hx - S.cam), Math.max(top, hy - 22), false, 140);
          }
        }

        drawHud();
        const blink = Math.floor(G.t * 2.5) % 2 === 0;
        if (!['win', 'prompt', 'special', 'approach', 'lose', 'sacrifice', 'farewell'].includes(S.phase)) {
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
        if (S.phase === 'lose') {
          ctx.fillStyle = 'rgba(20,8,30,0.5)';
          ctx.fillRect(0, 30, G.W, G.H - 30);
          G.text(TEXT.lose, G.W / 2, Math.round(G.H * 0.38), { color: '#ffffff', align: 'center', shadow: '#1b1433' });
          if (S.pt > 1.2) loseBtns().forEach(({ label, r: [x, y, w, h] }, i) => {
            G.box(x, y + 2, w, h, i ? '#2a1a4a' : '#7a2a10', '#1b1433');
            G.box(x, y, w, h, i ? '#5a4a8a' : '#ffb020', '#1b1433');
            G.text(label, x + w / 2, y + 5, { color: i ? '#ffffff' : '#3a1a08', align: 'center' });
          });
        }
        D.draw();
        S.cam = camF;
      },

      down(x, y, id) {
        if (y < 30 && x > G.W - 72 && x < G.W - 50) { A.setMuted(!A.muted); return; }
        if (D.tap()) return;
        if (S.phase === 'prompt') {
          const [bx, by, bw, bh] = specialBtn();
          if (x >= bx - 6 && x < bx + bw + 6 && y >= by - 6 && y < by + bh + 8) useSpecial();
          return;
        }
        if (S.phase === 'lose') {
          if (S.pt > 1.2) for (const b of loseBtns()) {
            const [bx, by, bw, bh] = b.r;
            if (x >= bx - 3 && x < bx + bw + 3 && y >= by - 4 && y < by + bh + 6) { A.play('blip'); G.transition(b.go); return; }
          }
          return;
        }
        if (S.phase === 'win') return;   // 通关后停在结局画面，点了也不跳走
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
    // 调试：直接从「刚打败恶龙」开始（正常结局）
    if (BOSS && opt.won) {
      boy.x = 120; boy.y = F(); S.cam = G.clamp(boy.x - G.W * 0.35, 0, LW - G.W);
      S.phase = 'fight';
      dr.hp = 0;
      win();
    }
    // 调试：直接从通关后的「找宝箱」开始
    if (BOSS && opt.explore) {
      dr.gone = true; dr.hp = 0; S.cage = false;
      girl.mode = 'free'; girl.x = LW - 110; girl.y = F();
      boy.x = LW - 134; boy.y = F();
      S.cam = LW - G.W;
      A.startBgm('love');
      startExplore();
    }
    return scene;
  };
})();
