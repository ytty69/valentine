/* 打恶龙：城堡顶上的射击战
   - 手指按住左右拖动：他跟着移动躲火球；弹弓自动连射
   - 捡到了特殊道具（小恶魔发箍）时：恶龙只剩 1/10 血时暂停，提示使用 → 她变身，打掉恶龙当前血量的 8 成 → 恶龙眩晕，他边靠近边射击完成击杀
   - 没捡到：正常打完
   - 打赢：恶龙消失，两人抱在一起；输了：点击再来一次
   背景画在一半分辨率的画布上再放大；角色、恶龙、子弹、文字画在原分辨率上 */
(function () {
  // ================= 文字和数值都在这里 =================
  const TEXT = {
    hint: '按住左右拖动，躲开火球！',
    ready: '可以使用特殊道具了！',
    button: '使用 小恶魔发箍',
    girlPower: '敢欺负我？！\n看招！',
    stunned: '恶龙晕倒了！',
    charge: '趁现在！冲啊！',
    win: '恶龙被打败啦！',
    end: '~ 情人节快乐 ♥ ~',
    restart: '点击重新开始',
    lose: '被恶龙打倒了…',
    retry: '点击再试一次',
  };
  const DRAGON_HP = 2200;
  // 武器等级 → [射击间隔秒, 是否三连发]
  const WEAPON = [[0.5, false], [0.42, false], [0.27, false], [0.27, true]];
  const SKY = ['#1a0a2e', '#2a1042', '#3e1858', '#5a2266'];

  G.Battle = function () {
    const A = G.audio, ART = G.ART, P = ART.sprites(), UI = G.UI, GAME = G.GAME;
    const W = () => G.W, H = () => G.H, floorY = () => G.H - 56;
    const S = {
      phase: 'intro', pt: 0, t: 0, ft: 0,   // ft：战斗中的时间（暂停时不走），恶龙按它飞
      boy: { x: G.W / 2, y: 0, tx: G.W / 2, hp: G.maxHp(), inv: 0, shot: 0 },
      dragon: { x: G.W / 2, y: 92, hp: DRAGON_HP, hit: 0, flip: false, cd: 1.5, n: 0, stunned: false, gone: false, h0: 0, hs: 0 },
      girl: { mode: 'held', x: 0, y: 0, vy: 0 },
      bullets: [], fire: [], parts: [], floats: [], bubble: null, drag: null, specialUsed: false, hitSfx: 0,
    };
    S.boy.y = floorY();
    let wb = null, sky = null, skyKey = '';

    const part = o => S.parts.push(Object.assign({ vx: 0, vy: 0, g: 0, s: 2 }, o));
    const float = (text, x, y, c = '#ffffff') => S.floats.push({ text, x, y, c, life: 1.4 });
    const setPhase = p => { S.phase = p; S.pt = 0; };
    const dr = S.dragon, boy = S.boy, girl = S.girl;
    // 恶龙身上几个点的位置（原分辨率）：图左上角、爪子、嘴、头
    const dTop = () => [dr.x - ART.DRAGON_W, dr.y - ART.DRAGON_H];
    const mirror = sx => (dr.flip ? (ART.DRAGON_W - sx) : sx) * 2;
    const clawPos = () => { const [x, y] = dTop(); return [x + mirror(ART.CLAW[0]), y + ART.CLAW[1] * 2]; };
    const mouthPos = () => { const [x, y] = dTop(); return [x + mirror(3), y + 32]; };
    const headPos = () => { const [x, y] = dTop(); return [x + mirror(10), y + 18]; };
    const hitDragon = (x, y) => !dr.gone && Math.abs(x - dr.x) < 40 && y > dr.y - 38 && y < dr.y + 42;
    const bossSpot = () => [G.W * 0.2, dr.y + 44];

    function burst(x, y, n, cols, sp = 60) {
      for (let i = 0; i < n; i++) {
        const a = G.rand(0, Math.PI * 2), v = G.rand(sp * 0.3, sp);
        part({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: G.rand(0.3, 0.7), c: G.pick(cols) });
      }
    }

    // ---------- 恶龙出招 ----------
    function dragonAttack() {
      const [mx, my] = mouthPos(), aim = Math.atan2(boy.y - 20 - my, boy.x - mx), angry = dr.hp < DRAGON_HP * 0.5;
      const shoot = (a, v) => S.fire.push({ x: mx, y: my, vx: Math.cos(a) * v, vy: Math.sin(a) * v });
      A.play('fireball');
      dr.n++;
      if (!angry) { shoot(aim, 95); dr.cd = 1.25; return; }
      if (dr.n % 2) { for (const k of [-1, 0, 1]) shoot(aim + k * 0.28, 105); dr.cd = 1; }
      else { for (let k = -3; k <= 3; k++) shoot(Math.PI / 2 + k * 0.24, 75); dr.cd = 1.3; }
    }

    // ---------- 他射击 ----------
    // dir：0 朝上射，Math.PI / 2 朝右平射（冲过去击杀眩晕的恶龙时）
    function boyShoot(lv, dir = 0) {
      const [, tri] = WEAPON[lv], x = boy.x + (dir ? 12 : 7), y = boy.y - (dir ? 20 : 34);
      const add = a => S.bullets.push({ x, y, vx: Math.sin(a) * 280, vy: -Math.cos(a) * 280, lv });
      add(dir);
      if (tri) { add(dir - 0.12); add(dir + 0.12); }
      A.play('shoot');
    }
    function damage(n) {
      if (S.phase !== 'fight') return;
      dr.hp = Math.max(0, dr.hp - n);
      dr.hit = 0.06;
      if ((S.hitSfx -= 1) <= 0) { A.play('hit'); S.hitSfx = 2; }
      // 有特殊道具：血量到 1/10 时暂停，提示使用
      if (GAME.special && !S.specialUsed && dr.hp <= DRAGON_HP * 0.1) {
        setPhase('prompt');
        A.play('sparkle');
        for (const f of S.fire) burst(f.x, f.y, 4, ['#ff9f1c', '#ffd23f']);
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
      float(TEXT.win, G.W / 2, 96, '#ffd23f');
    }
    function hurtBoy() {
      if (boy.inv > 0 || S.phase !== 'fight') return;
      boy.hp -= 10;
      boy.inv = 1.2;
      A.play('hurt');
      G.shake = 4;
      burst(boy.x, boy.y - 20, 10, ['#ff5a36', '#ffd23f', '#ffffff']);
      if (boy.hp <= 0) { setPhase('lose'); S.fire = []; A.stopBgm(); A.play('thud'); }
    }

    // 按钮：「使用特殊道具」
    const specialBtn = () => { const w = 132, h = 28; return [Math.round((G.W - w) / 2), Math.round(G.H * 0.64), w, h]; };
    function useSpecial() {
      S.specialUsed = true;
      setPhase('special');
      dr.h0 = dr.hp;
      const [cx, cy] = clawPos();
      girl.x = cx; girl.y = cy + 30;
      A.play('transform');
      G.flash = 0.6;
    }

    // ---------- 画背景：暴风雨的夜空 + 远处的塔 + 城堡顶上的石墙 ----------
    function drawBg() {
      const W2 = G.W / 2, H2 = Math.ceil(G.H / 2), fy = Math.round(floorY() / 2) + 1;
      if (skyKey !== W2 + 'x' + fy) { sky = G.bands(W2, fy, SKY); skyKey = W2 + 'x' + fy; }
      G.ctx.drawImage(sky, 0, 0);
      for (let k = 0; k < 4; k++) {
        const x = ((k * 37 + G.t * (3 + k)) % (W2 + 40)) - 20, y = 20 + k * 14;
        G.rect(x, y, 26, 4, '#2a1438');
        G.rect(x + 4, y - 3, 16, 3, '#2a1438');
      }
      // 远处的塔
      for (const [x, h] of [[8, 40], [W2 - 22, 52], [W2 * 0.45, 30]]) {
        G.rect(x, fy - h, 12, h, '#241038');
        for (let j = 0; j < 8; j++) G.rect(x + 6 - Math.round(j * 0.8) - 1, fy - h - 8 + j, Math.round(j * 1.6) + 2, 1, '#241038');
        G.rect(x + 5, fy - h + 8, 2, 3, Math.floor(G.t * 5 + x) % 3 ? '#ff5a36' : '#ffb347');
      }
      // 城堡顶的石墙（他站的地方）
      G.rect(0, fy, W2, H2 - fy, '#6a5a7a');
      for (let y = fy + 3, r = 0; y < H2; y += 4, r++) {
        G.rect(0, y, W2, 1, '#5a4a6a');
        for (let x = (r % 2) * 3; x < W2; x += 6) G.rect(x, y - 3, 1, 3, '#5a4a6a');
      }
      for (let x = 0; x < W2; x += 6) G.rect(x, fy - 3, 4, 3, '#6a5a7a');
      G.rect(0, fy, W2, 1, '#8a7a9a');
      // 打雷
      if (Math.sin(G.t * 2.3) * Math.sin(G.t * 5.1) > 0.93) { G.ctx.fillStyle = 'rgba(255,255,255,0.25)'; G.ctx.fillRect(0, 0, W2, H2); }
    }

    function drawDragon() {
      if (dr.gone) return;
      const [x, y] = dTop(), fr = dr.stunned ? 1 : ART.wingFrame(S.t, 8);
      const white = dr.hit > 0 || (S.phase === 'win' && Math.floor(S.pt * 14) % 2);
      G.draw(ART.dragon(fr, white), Math.round(x), Math.round(y), 2, dr.flip);
      if (dr.stunned) {   // 头上转圈的小星星
        const [hx, hy] = headPos();
        for (let k = 0; k < 3; k++) {
          const a = S.t * 4 + k * 2.1, sx = hx + Math.cos(a) * 14, sy = hy - 14 + Math.sin(a) * 4;
          G.rect(sx - 2, sy, 5, 1, '#ffd23f'); G.rect(sx, sy - 2, 1, 5, '#ffd23f');
        }
      }
    }
    function drawGirl() {
      if (girl.mode === 'held') {
        const [cx, cy] = clawPos();
        ART.drawHero(P.girl, cx, cy + 30, { ang: Math.sin(S.t * 3) * 0.12 });
        return;
      }
      if (girl.mode === 'boss') {
        // 变身后的她：放大 1.5 倍、身后一圈一圈的暗粉色光
        const r = 34 + Math.sin(S.t * 6) * 3;
        G.circle(girl.x, girl.y - 30, r, 'rgba(255,77,109,0.18)');
        G.circle(girl.x, girl.y - 30, r * 0.7, 'rgba(194,24,91,0.25)');
        ART.drawHero(P.girlBoss, girl.x, girl.y + Math.round(Math.sin(S.t * 3) * 3), { scale: 1.5 });
        return;
      }
      ART.drawHero(P.girl, girl.x, girl.y, { ang: girl.ang || 0, flip: girl.flip });
    }
    function drawBullet(b) {
      if (b.lv >= 3) { G.draw(G.SPR.heartS, b.x - 2, b.y - 2); return; }
      if (b.lv === 2) { G.rect(b.x - 1, b.y - 3, 2, 6, '#ffffff'); G.rect(b.x - 1, b.y + 1, 2, 3, '#a8e4fa'); return; }
      G.rect(b.x - 1, b.y - 1, 3, 3, '#1b1433'); G.rect(b.x - 1, b.y - 1, 2, 2, '#c8c0d0');
    }
    function drawHud() {
      G.rect(0, 0, G.W, 30, 'rgba(27,20,51,0.85)');
      G.text('恶龙', 5, 4, { color: '#ffb3c6' });
      const bx = 34, bw = G.W - 42, k = dr.hp / DRAGON_HP;
      G.rect(bx - 1, 5, bw + 2, 9, '#ffffff');
      G.rect(bx, 6, bw, 7, '#3a1020');
      G.rect(bx, 6, Math.round(bw * k), 7, k < 0.1 ? '#ffd23f' : '#e23b4b');
      G.rect(bx, 6, Math.round(bw * k), 2, k < 0.1 ? '#fff6d0' : '#ff8a96');
      if (GAME.special && !S.specialUsed) G.rect(bx + Math.round(bw * 0.1), 4, 1, 11, '#ffd23f');   // 1/10 的位置
      UI.hearts(5, 19, Math.max(0, boy.hp), G.maxHp());
      G.text('弹弓Lv' + GAME.weapon, G.W - 6, 18, { color: '#ffd23f', align: 'right' });
      G.draw(A.muted ? G.SPR.soundOff : G.SPR.soundOn, G.W - 66, 19);
    }

    A.startBgm('battle');
    A.play('roar');

    return {
      update(dt) {
        S.t += dt; S.pt += dt;
        const fy = floorY();
        boy.inv = Math.max(0, boy.inv - dt);
        dr.hit = Math.max(0, dr.hit - dt);

        if (S.phase === 'intro' && S.pt > 1.8) setPhase('fight');
        const fighting = S.phase === 'fight' || S.phase === 'intro';
        // 恶龙飞来飞去（战斗中），朝向他
        if (fighting) {
          S.ft += dt;
          dr.x = G.W / 2 + Math.sin(S.ft * 0.6) * (G.W / 2 - 56);
          dr.y = 92 + Math.sin(S.ft * 1.3) * 8;
          dr.flip = boy.x > dr.x;
        }
        // 他跟着手指移动
        if (fighting) {
          const dx = boy.tx - boy.x;
          boy.x += Math.sign(dx) * Math.min(Math.abs(dx), 170 * dt);
          boy.x = G.clamp(boy.x, 12, G.W - 12);
          boy.y = fy;
        }
        if (S.phase === 'fight') {
          if ((boy.shot -= dt) <= 0) { boy.shot = WEAPON[GAME.weapon][0]; boyShoot(GAME.weapon); }
          if ((dr.cd -= dt) <= 0) dragonAttack();
        }

        // ---- 变身大招 ----
        if (S.phase === 'special') {
          const p = S.pt, [tx, ty] = bossSpot();
          // 恶龙往右边让开，转过来面对她
          dr.x += (G.W * 0.64 - dr.x) * Math.min(1, dt * 3);
          dr.flip = false;
          if (p > 0.3 && girl.mode === 'held') { girl.mode = 'boss'; G.flash = 0.5; G.shake = 3; burst(girl.x, girl.y - 20, 24, ['#ff4d6d', '#ffffff', '#c2185b']); }
          if (girl.mode === 'boss') { girl.x += (tx - girl.x) * Math.min(1, dt * 4); girl.y += (ty - girl.y) * Math.min(1, dt * 4); }
          if (p > 0.9 && !S.bubble) S.bubble = { text: TEXT.girlPower, life: 1.4, who: 'girl' };
          if (p > 1.4 && p < 2.8) {
            // 爱心弹幕：一颗颗大爱心砸向恶龙，血量打掉 8 成
            if (Math.random() < dt * 22) S.parts.push({ spr: G.SPR.heartS, x: girl.x + 12, y: girl.y - 40, vx: (dr.x - girl.x) * 2.6 + G.rand(-20, 20), vy: (dr.y - girl.y + 40) * 2.6 + G.rand(-20, 20), g: 0, life: 0.38, big: true });
            dr.hp = dr.h0 - dr.h0 * 0.8 * Math.min(1, (p - 1.4) / 1.4);
            dr.hit = Math.floor(p * 10) % 2 ? 0.05 : 0;
            if (Math.floor(p * 8) !== Math.floor((p - dt) * 8)) { A.play('hit'); G.shake = 2; burst(dr.x + G.rand(-20, 20), dr.y + G.rand(-15, 15), 6, ['#ff4d6d', '#ffffff', '#ffb3c6']); }
          }
          if (p > 2.8 && !dr.stunned) {
            dr.stunned = true;
            dr.hs = dr.hp;
            A.play('thud');
            G.shake = 4;
            float(TEXT.stunned, G.W / 2, 120, '#ffd23f');
          }
          // 晕倒的恶龙摔到城墙上（右边）
          if (dr.stunned) { dr.x += (G.W * 0.7 - dr.x) * Math.min(1, dt * 3); dr.y = Math.min(fy - 40, dr.y + 260 * dt); dr.flip = false; }
          if (p > 3.6) { setPhase('approach'); float(TEXT.charge, G.W / 2, 100, '#ffffff'); A.play('jump'); }
        }
        // ---- 眩晕的恶龙趴在城墙上：他边走过去边平射 ----
        if (S.phase === 'approach') {
          const k = Math.min(1, S.pt / 2.6), x0 = S.ax0 == null ? (S.ax0 = boy.x) : S.ax0, x1 = dr.x - 62;
          boy.x = x0 + (x1 - x0) * G.ease.inOut(k);
          boy.y = fy;
          dr.y = fy - 40;
          if ((boy.shot -= dt) <= 0) { boy.shot = 0.14; boyShoot(GAME.weapon, Math.PI / 2); }
          dr.hp = dr.hs * (1 - k);
          if (k >= 1) win();
        }

        // ---- 结局 ----
        if (S.phase === 'win') {
          const p = S.pt, [hx, hy] = clawPos();
          if (!dr.gone && Math.random() < dt * 8) burst(dr.x + G.rand(-36, 36), dr.y + G.rand(-30, 25), 10, ['#ff9f1c', '#ffd23f', '#ffffff', '#7a2a8a'], 70);
          if (p > 1.2 && !dr.gone) { dr.gone = true; burst(dr.x, dr.y, 50, ['#ffffff', '#ffd23f', '#a64ab4', '#ff4d6d'], 110); A.play('boom'); G.flash = 0.5; }
          // 她：被抓着的 → 掉下来；变身的 → 变回原样飘下来
          if (girl.mode === 'held' && p > 0.4) { girl.mode = 'fall'; girl.x = hx; girl.y = hy + 30; girl.vy = 0; }
          if (girl.mode === 'boss' && p > 1.4) { girl.mode = 'fall'; G.flash = 0.4; burst(girl.x, girl.y - 20, 20, ['#ff4d6d', '#ffffff']); girl.vy = 0; A.play('sparkle'); }
          if (girl.mode === 'fall') {
            girl.vy += 300 * dt; girl.y += girl.vy * dt;
            girl.x += (G.W / 2 + 12 - girl.x) * Math.min(1, dt * 2);
            if (girl.y >= fy) { girl.y = fy; girl.mode = 'free'; A.play('step'); }
          }
          boy.y += (fy - boy.y) * Math.min(1, dt * 4);
          if (p > 1.8) boy.x += (G.W / 2 - 12 - boy.x) * Math.min(1, dt * 3);
          if (girl.mode === 'free' && p > 1.8) girl.x += (G.W / 2 + 12 - girl.x) * Math.min(1, dt * 3);
          // 抱在一起：往中间靠、身体倾斜
          if (p > 3 && girl.mode === 'free') {
            const lean = Math.min(1, (p - 3) / 0.3);
            girl.ang = -0.14 * lean; girl.flip = true;
            boy.lean = lean;
            if (!S.hugged) { S.hugged = true; A.play('love'); }
            if (Math.random() < dt * 6) S.parts.push({ spr: G.SPR.heartS, x: G.W / 2 + G.rand(-10, 10), y: fy - 40, vx: G.rand(-25, 25), vy: G.rand(-60, -30), g: 0, life: 1.6 });
          }
        }

        // ---- 子弹、火球、粒子 ----
        for (const b of S.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; if (hitDragon(b.x, b.y)) { b.dead = true; burst(b.x, b.y, 3, ['#ffffff', '#ffd23f']); damage(GAME.atk); } }
        S.bullets = S.bullets.filter(b => !b.dead && b.y > -10 && b.x > -10 && b.x < G.W + 10);
        for (const f of S.fire) {
          f.x += f.vx * dt; f.y += f.vy * dt;
          if (Math.abs(f.x - boy.x) < 10 && f.y > boy.y - 32 && f.y < boy.y - 2) { f.dead = true; burst(f.x, f.y, 8, ['#ff9f1c', '#ffd23f']); hurtBoy(); }
        }
        S.fire = S.fire.filter(f => !f.dead && f.y < G.H + 10 && f.x > -10 && f.x < G.W + 10);
        for (const p of S.parts) { p.vy += (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
        S.parts = S.parts.filter(p => p.life > 0);
        for (const f of S.floats) { f.y -= 10 * dt; f.life -= dt; }
        S.floats = S.floats.filter(f => f.life > 0);
        if (S.bubble && (S.bubble.life -= dt) <= 0) S.bubble = null;
      },

      draw(ctx) {
        const W2 = G.W / 2, H2 = Math.ceil(G.H / 2);
        if (!wb || wb.width !== W2 || wb.height !== H2) wb = G.makeCanvas(W2, H2);
        const main = G.ctx;
        G.ctx = wb.getContext('2d');
        G.ctx.imageSmoothingEnabled = false;
        drawBg();
        G.ctx = main;
        ctx.drawImage(wb, 0, 0, W2 * 2, H2 * 2);

        if (girl.mode === 'held') drawGirl();
        drawDragon();
        if (girl.mode !== 'held') drawGirl();
        // 火球：橙色外圈 + 黄色芯，一闪一闪
        for (const f of S.fire) {
          const fl = Math.floor(G.t * 20) % 2;
          G.rect(f.x - f.vx * 0.04 - 1, f.y - f.vy * 0.04 - 1, 3, 3, '#ff5a36');
          G.circle(f.x, f.y, 4, '#ff5a36');
          G.circle(f.x, f.y, 3, fl ? '#ff9f1c' : '#ffb347');
          G.rect(f.x - 1, f.y - 1, 2, 2, '#fff6d0');
        }
        for (const b of S.bullets) drawBullet(b);
        // 他（受击后无敌时间里一闪一闪），手里举着弹弓
        const lose = S.phase === 'lose';
        if (!(boy.inv > 0 && Math.floor(S.t * 16) % 2)) {
          const lean = boy.lean || 0;
          ART.drawHero(P.boy, boy.x + lean * 4, boy.y, { ang: lose ? -1.45 : 0.14 * lean, walk: S.phase === 'approach' });
          if (S.phase === 'approach') {   // 平举弹弓
            const x = Math.round(boy.x) + 12, y = Math.round(boy.y) - 20;
            G.rect(x, y - 3, 4, 1, '#8a5a3c'); G.rect(x, y + 3, 4, 1, '#8a5a3c'); G.rect(x - 3, y, 4, 1, '#6e4630'); G.rect(x + 3, y - 2, 1, 5, '#ff4d6d');
          } else if (!lose && S.phase !== 'win') {
            const x = Math.round(boy.x) + 7, y = Math.round(boy.y) - 30;
            G.rect(x - 3, y - 4, 1, 4, '#8a5a3c'); G.rect(x + 3, y - 4, 1, 4, '#8a5a3c');
            G.rect(x - 2, y, 5, 1, '#8a5a3c'); G.rect(x, y + 1, 1, 4, '#6e4630');
            G.rect(x - 2, y - 4, 5, 1, '#ff4d6d');
          }
        }
        for (const p of S.parts) {
          if (p.life < 0.15 && Math.floor(G.t * 20) % 2) continue;
          if (p.spr) G.draw(p.spr, p.x - (p.big ? 5 : 2), p.y - (p.big ? 5 : 2), p.big ? 2 : 1);
          else G.rect(p.x, p.y, p.s, p.s, p.c);
        }
        for (const f of S.floats) G.text(f.text, f.x, f.y, { color: f.c, align: 'center', shadow: '#1b1433' });
        if (S.bubble) UI.bubble(S.bubble.text, girl.x, girl.y - 64);

        drawHud();
        const blink = Math.floor(G.t * 2.5) % 2 === 0;
        if (S.phase === 'intro') {
          if (Math.floor(S.t * 8) % 2) ART.logo('BATTLE!', Math.round(G.H * 0.4), '#ff4d6d', 3, '#ffb3c6');
          G.text(TEXT.hint, G.W / 2, Math.round(G.H * 0.4) + 30, { color: '#ffffff', align: 'center', shadow: '#1b1433' });
        }
        if (S.phase === 'fight' && S.pt < 2.5) G.text(TEXT.hint, G.W / 2, G.H - 22, { color: '#ffffff', align: 'center', shadow: '#1b1433' });
        if (S.phase === 'prompt') {
          ctx.fillStyle = 'rgba(20,8,30,0.45)';
          ctx.fillRect(0, 30, G.W, G.H - 30);
          G.text(TEXT.ready, G.W / 2, Math.round(G.H * 0.64) - 22, { color: '#ffd23f', align: 'center', shadow: '#1b1433', wave: true });
          const [x, y, w, h] = specialBtn(), off = blink ? 0 : 2;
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
          if (S.pt > 5.6 && blink) G.text(TEXT.restart, G.W / 2, G.H - 22, { color: '#ffffff', align: 'center', shadow: '#1b1433' });
        }
        if (lose) {
          ctx.fillStyle = 'rgba(20,8,30,0.5)';
          ctx.fillRect(0, 30, G.W, G.H - 30);
          G.text(TEXT.lose, G.W / 2, Math.round(G.H * 0.42), { color: '#ffffff', align: 'center', shadow: '#1b1433' });
          if (S.pt > 1.2 && blink) G.text(TEXT.retry, G.W / 2, Math.round(G.H * 0.42) + 20, { color: '#ffd23f', align: 'center', shadow: '#1b1433' });
        }
      },

      down(x, y, id) {
        if (y < 30 && x > G.W - 72 && x < G.W - 50) { A.setMuted(!A.muted); return; }
        if (S.phase === 'prompt') {
          const [bx, by, bw, bh] = specialBtn();
          if (x >= bx - 6 && x < bx + bw + 6 && y >= by - 6 && y < by + bh + 8) useSpecial();
          return;
        }
        if (S.phase === 'lose' && S.pt > 1.2) { A.play('blip'); G.transition(() => G.Battle()); return; }
        if (S.phase === 'win' && S.pt > 5.6) { A.play('coin'); G.transition(() => G.Intro()); return; }
        S.drag = id;
        boy.tx = x;
      },
      move(x, y, id) { if (S.drag === id) boy.tx = x; },
      up(x, y, id) { if (S.drag === id) S.drag = null; },
      _state: S,
    };
  };
})();
