/* 开场：「小邹老公的情人节大冒险」→ 两人在花园里玩 → 天突然变黑，恶龙飞来把老婆大人抓走 → 「开启冒险」
   场景画在一半分辨率的离屏画布上再放大 2 倍；两个角色和文字画在原分辨率上 */
(function () {
  // ================= 文字都在这里，改这里就行 =================
  const TEXT = {
    titleTop: '小邹老公的',
    title: '情人节大冒险',
    caught: '抓到你啦~',
    help: '救命呀！',
    shout: '放开她！！',
  };
  // 字幕 [开始秒, 结束秒, 文字]
  const CAPTIONS = [
    [0.4, 2.6, '情人节的下午…'],
    [2.6, 4.8, '我们在花园里追着玩~'],
    [7, 8.6, '咦？天怎么突然黑了…'],
    [8.6, 9.8, '是恶龙！！'],
    [12, 13.4, '老婆大人被恶龙抓走了…'],
    [13.4, 14.8, '一定要把老婆大人救回来！'],
  ];
  // ---------- 剧情时间轴（秒） ----------
  const T = { settle: 5, dark: 6.8, roar: 8.4, grab: 9.6, flyAway: 9.9, chase: 10, end: 14.8, fade: 0.6 };
  const DAY = ['#8fd0f5', '#a6daf6', '#bfe5f7', '#ffdce8', '#ffc8da'];

  // 「开启冒险」页的他：着急地来回踱步 → 停下来抹眼泪、急得跺脚，5 秒一轮
  // 汗滴的像素图：k 描边 / b 水蓝 / w 高光
  const SWEAT = ['..k..', '.kbk.', '.kbk.', 'kwbbk', 'kwbbk', 'kbbbk', '.kkk.'];
  const SWEAT_C = { k: '#1b4a7a', b: '#7cc8ff', w: '#ffffff' };
  function drawWorriedBoy(img, cx, feet, t) {
    const c = t % 5, P = G.ART;
    if (c < 2.6) {
      // 来回踱步（左右各走一趟），头上冒汗
      const k = c / 2.6, x = cx + Math.sin(k * Math.PI * 2) * 22, left = Math.cos(k * Math.PI * 2) < 0;
      P.drawHero(img, x, feet, { flip: left, walk: true });
      // 漫画式的大汗滴（深色描边 + 白色高光）贴在额头边上，一颗小汗珠往外甩
      const d = left ? -1 : 1, sx = Math.round(x) + d * 15 - 5, sy = feet - 32 + (Math.floor(c * 4) % 2);
      SWEAT.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') G.rect(sx + i * 2, sy + j * 2, 2, 2, SWEAT_C[ch]); }));
      const f = (c * 1.6) % 1;
      if (f < 0.7) {
        const fx = sx + 4 + d * Math.round(8 + f * 10), fy = sy - 4 + Math.round(f * f * 16);
        G.rect(fx, fy, 3, 3, '#1b4a7a'); G.rect(fx + 1, fy, 1, 2, '#7cc8ff'); G.rect(fx + (d > 0 ? 0 : 2), fy, 1, 1, '#ffffff');
      }
      return;
    }
    // 站住哭：身子一抖一抖，两行眼泪往下掉，时不时急得跳一下
    const s = c - 2.6, stomp = s > 1.6 && s < 2.2 ? -Math.round(Math.abs(Math.sin((s - 1.6) * Math.PI * 3)) * 3) : 0;
    const shake = Math.floor(t * 10) % 2;
    P.drawHero(img, cx + shake, feet, { dy: stomp });
    const ex = [cx - 5 + shake, cx + 4 + shake], ey = feet - 19 + stomp;
    for (const x of ex) {
      G.rect(x, ey, 1, 2, '#7cc8ff');
      for (let i = 0; i < 2; i++) {
        const p = ((s * 1.8 + i * 0.5) % 1), y = ey + 2 + Math.round(p * 16);
        if (y < feet - 2) G.rect(x + (x < cx ? -Math.round(p * 3) : Math.round(p * 3)), y, 2, 2, '#7cc8ff');
      }
    }
    // 「呜呜…」小字
    if (Math.floor(t * 2) % 2) G.text('呜呜…', cx + 22, feet - 44, { color: '#ffffff', align: 'center', shadow: '#1b1433' });
  }

  G.Intro = function () {
    const A = G.audio, ART = G.ART, P = ART.sprites();
    const S = { phase: 'start', t: 0, pt: 0, parts: [], floats: [], hops: {}, bubbles: {}, leaving: 0, gone: false, ei: 0 };
    const clouds = [[10, 14, 14], [50, 26, 10], [78, 10, 12]];
    const flowers = Array.from({ length: 40 }, (_, i) => [(i * 37) % 200, (i * 13) % 30, ['#ff4d6d', '#ffffff', '#ffd23f', '#ff8fb3', '#b388ff'][i % 5]]);
    const bushes = [[14, ART.bush(20, 13, 6)], [70, ART.bush(22, 14, 7)], [104, ART.bush(16, 11, 5)]];
    let wb = null, sky = null, skyKey = '';

    const dims = () => { const H2 = Math.ceil(G.H / 2); return { W2: G.W / 2, H2, gy: Math.round(H2 * 0.74) }; };
    const part = o => S.parts.push(Object.assign({ vx: 0, vy: 0, g: 0, s: 1 }, o));
    const float = (text, x, y, c = '#ffffff') => S.floats.push({ text, x, y, c, life: 0.9 });
    const hop = (who, dur, h) => { S.hops[who] = { t0: S.t, dur, h }; };
    const hopY = who => {
      const h = S.hops[who];
      if (!h || S.t - h.t0 > h.dur) return 0;
      return -Math.round(Math.sin((S.t - h.t0) / h.dur * Math.PI) * h.h);
    };
    const say = (who, text, life = 1.6) => { S.bubbles[who] = { text, life }; };
    const darkness = t => (S.phase === 'title' ? 1 : G.clamp((t - T.dark) / 1, 0, 1));

    // ---------- 剧情事件 ----------
    const events = [];
    const at = (t, fn) => events.push({ t, fn });
    for (let t = 0.6; t < T.settle; t += 0.7) at(t, () => { hop(Math.random() < 0.5 ? 'girl' : 'boy', 0.3, 5); A.play('step'); });
    at(T.settle + 0.4, () => {
      const { W2, gy } = dims(), mid = W2 / 2;
      A.play('love');
      say('girl', TEXT.caught, 1.6);
      hop('girl', 0.35, 6); hop('boy', 0.35, 6);
      for (let i = 0; i < 8; i++) part({ spr: G.SPR.heartS, x: mid + G.rand(-6, 6), y: gy - 18, vx: G.rand(-12, 12), vy: G.rand(-30, -14), life: 1.3 });
    });
    at(T.dark, () => { A.play('rumble'); A.stopBgm(); });   // 天一黑，情歌停下
    at(T.dark + 0.9, () => {
      const { W2, gy } = dims();
      float('!', W2 / 2 - 9, gy - 22, '#ffd23f');
      float('!', W2 / 2 + 9, gy - 22, '#ffd23f');
      hop('girl', 0.25, 4); hop('boy', 0.25, 4);
    });
    at(T.roar, () => { A.play('roar'); G.shake = 3; });
    at(T.grab, () => {
      const { W2, gy } = dims();
      A.play('hurt');
      G.shake = 2;
      G.flash = 0.25;
      say('girl', TEXT.help, 2.2);
      hop('boy', 0.4, 8);
      for (let i = 0; i < 12; i++) part({ x: W2 / 2 + 9 + G.rand(-6, 6), y: gy - 6, vx: G.rand(-30, 30), vy: G.rand(-40, -10), g: 80, life: 0.7, c: G.pick(['#ff8fb3', '#ffffff', '#6abf5a']) });
    });
    at(T.grab + 0.5, () => A.startBgm('rush'));   // 她被抓走后换成急促激昂的曲子，一直到标题页
    at(T.chase + 0.2, () => { say('boy', TEXT.shout, 1.8); A.play('jump'); });
    at(T.flyAway + 1.2, () => A.play('roar'));
    events.sort((a, b) => a.t - b.t);

    // ---------- 两人和恶龙在每个时刻的位置（一半分辨率） ----------
    function girlX(t, W2) {
      const mid = W2 / 2;
      if (t < T.settle) return mid + Math.sin(t * 1.8) * 24;
      return mid + Math.sin(T.settle * 1.8) * 24 + (mid + 9 - mid - Math.sin(T.settle * 1.8) * 24) * G.ease.inOut(Math.min(1, (t - T.settle) / 0.5));
    }
    function boyX(t, W2) {
      const mid = W2 / 2;
      if (t < 0.4) return mid - 22;
      if (t < T.settle) return mid + Math.sin((t - 0.55) * 1.8) * 24;
      if (t < T.chase) {
        const x0 = mid + Math.sin((T.settle - 0.55) * 1.8) * 24;
        return x0 + (mid - 9 - x0) * G.ease.inOut(Math.min(1, (t - T.settle) / 0.5));
      }
      return mid - 9 + 24 * Math.min(1, (t - T.chase) / 1.4);
    }
    // 恶龙图左上角的位置；null 表示不在画面里
    function dragonPos(t, d) {
      const { W2, gy } = d, gx = W2 / 2 + 9, gf = gy + 4;
      const grabX = gx - ART.CLAW[0], grabY = gf - 15 - ART.CLAW[1];
      if (t < T.roar) return null;
      if (t < T.grab) {
        const p = G.ease.inOut((t - T.roar) / (T.grab - T.roar));
        return [W2 + 6 + (grabX - W2 - 6) * p, -46 + (grabY + 46) * p - Math.sin(p * Math.PI) * 10];
      }
      if (t < T.flyAway) return [grabX, grabY - Math.round((t - T.grab) * 6)];
      const p = (t - T.flyAway) / 2.2;
      if (p > 1) return null;
      return [grabX + p * p * 110, grabY - 2 - p * 80];
    }

    // ---------- 花园 ----------
    function drawGarden(d, t) {
      const { W2, H2, gy } = d, dk = darkness(t);
      if (skyKey !== W2 + 'x' + gy) { sky = G.bands(W2, gy, DAY); skyKey = W2 + 'x' + gy; }
      G.ctx.drawImage(sky, 0, 0);
      // 太阳（天黑后被乌云挡住）
      if (dk < 0.6) {
        G.circle(W2 - 18, 22, 7, '#fff3b0');
        G.circle(W2 - 18, 22, 5, '#ffe066');
      }
      for (const [cx, cy, w] of clouds) {
        const x = ((cx + G.t * 2) % (W2 + 30)) - 15, col = dk > 0.5 ? '#6a5a80' : '#ffffff';
        G.rect(x, cy, w, 3, col);
        G.rect(x + 2, cy - 2, w - 5, 2, col);
        G.rect(x + 4, cy - 3, 4, 1, col);
      }
      // 远处的小山
      for (let i = 0; i < W2; i += 2) {
        const h = Math.round(14 + Math.sin(i * 0.07) * 5 + Math.sin(i * 0.19) * 2);
        G.rect(i, gy - h, 2, h, '#7cc46a');
        G.rect(i, gy - h, 2, 1, '#a8e08a');
      }
      // 白色小栅栏 + 玫瑰丛
      for (let x = 0; x < W2; x += 4) {
        G.rect(x, gy - 9, 2, 9, '#ffffff');
        G.rect(x + 1, gy - 9, 1, 9, '#e0cce6');
      }
      G.rect(0, gy - 7, W2, 1, '#ffffff');
      G.rect(0, gy - 4, W2, 1, '#ffffff');
      for (const [bx, img] of bushes) if (bx < W2 + 10) G.draw(img, bx - img.width / 2, gy - img.height);
      // 草地 + 小花
      G.rect(0, gy, W2, H2 - gy, '#6abf5a');
      G.rect(0, gy, W2, 1, '#8fdc6f');
      for (const [fx, fy, c] of flowers) {
        if (fx >= W2) continue;
        G.rect(fx, gy + 3 + fy, 1, 1, c);
        G.rect(fx, gy + 4 + fy, 1, 1, '#3e8a3a');
      }
      // 蝴蝶（天黑前）
      if (dk < 0.3) {
        for (let k = 0; k < 2; k++) {
          const bx = W2 / 2 + Math.sin(G.t * 0.9 + k * 3) * 30, by = gy - 22 + Math.sin(G.t * 1.7 + k) * 6, f = Math.floor(G.t * 8 + k) % 2;
          const c = k ? '#ffb3c6' : '#ffd23f';
          G.rect(bx - 1 - f, by, 1 + f, 2, c);
          G.rect(bx + 1, by, 1 + f, 2, c);
          G.rect(bx, by, 1, 2, '#1b1433');
        }
      }
      // 天黑：一层层叠上去的暗紫色（分 4 档，保持像素风）
      const lv = Math.round(dk * 4);
      if (lv) {
        G.ctx.fillStyle = 'rgba(30,8,50,' + (lv * 0.14) + ')';
        G.ctx.fillRect(0, 0, W2, H2);
        if (dk > 0.6) {
          G.ctx.fillStyle = 'rgba(70,40,100,0.5)';
          for (const [cx, cy, w] of [[4, 8, 30], [40, 4, 36], [70, 12, 26]]) {
            G.ctx.fillRect(cx, cy, w, 5);
            G.ctx.fillRect(cx + 4, cy - 3, w - 8, 3);
          }
        }
      }
      // 打雷（恶龙出现前后）
      if (t > T.dark + 1 && t < T.grab + 1 && Math.sin(t * 9) > 0.97) {
        G.ctx.fillStyle = 'rgba(255,255,255,0.35)';
        G.ctx.fillRect(0, 0, W2, H2);
      }
    }

    function drawCaption(t) {
      const c = CAPTIONS.find(c => t >= c[0] && t < c[1]);
      if (!c) return;
      const s = Array.from(c[2]).slice(0, Math.floor((t - c[0]) * 16)).join('');
      G.box(8, 8, G.W - 16, 24, '#2a0a1e', '#ffd1dc');
      G.text(s, 16, 16, { color: '#ffffff' });
    }

    return {
      update(dt) {
        S.pt += dt;
        for (const p of S.parts) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
        S.parts = S.parts.filter(p => p.life > 0);
        for (const f of S.floats) { f.y -= 14 * dt; f.life -= dt; }
        S.floats = S.floats.filter(f => f.life > 0);
        for (const k in S.bubbles) if ((S.bubbles[k].life -= dt) <= 0) delete S.bubbles[k];
        if (S.phase === 'story') {
          S.t += dt;
          while (S.ei < events.length && events[S.ei].t <= S.t) events[S.ei++].fn();
          if (S.t >= T.end + T.fade) { S.phase = 'title'; S.pt = 0; }
        }
        if (S.leaving && (S.leaving += dt) > 0.4 && !S.gone) {
          S.gone = true;
          G.resetGame();
          A.startBgm('love');   // 回到家里：又是那首情歌（唱片机在放）
          G.transition(() => G.Home());
        }
      },

      draw(ctx) {
        const d = dims(), t = S.t, { W2, H2, gy } = d;
        if (!wb || wb.width !== W2 || wb.height !== H2) wb = G.makeCanvas(W2, H2);
        const main = G.ctx;
        G.ctx = wb.getContext('2d');
        G.ctx.imageSmoothingEnabled = false;
        drawGarden(d, t);
        for (const p of S.parts) {
          if (p.life < 0.2 && Math.floor(G.t * 20) % 2) continue;
          if (p.spr) G.draw(p.spr, p.x - 2, p.y - 2);
          else G.rect(p.x, p.y, p.s, p.s, p.c);
        }
        G.ctx = main;
        ctx.drawImage(wb, 0, 0, W2 * 2, H2 * 2);

        // ---- 原分辨率：角色 + 恶龙 ----
        const feet = (gy + 4) * 2, W = G.W;
        if (S.phase === 'start') {
          ART.drawHero(P.girl, W / 2 + 14, feet, { dy: -(Math.floor(G.t * 2) % 2) });
          ART.drawHero(P.boy, W / 2 - 14, feet, { dy: -(Math.floor(G.t * 2 + 1) % 2) });
        } else if (S.phase === 'title') {
          drawWorriedBoy(P.boy, W / 2, feet, S.pt);
        } else {
          const gx = girlX(t, W2), bx = boyX(t, W2), gxPrev = girlX(t - 0.05, W2), bxPrev = boyX(t - 0.05, W2);
          const running = t > 0.4 && t < T.settle + 0.5;
          ART.drawHero(P.boy, bx * 2, feet, { dy: hopY('boy'), flip: t < T.chase ? bx > bxPrev + 0.01 ? false : bx < bxPrev - 0.01 : false, walk: running || (t > T.chase && t < T.chase + 1.4) });
          const dp = dragonPos(t, d);
          if (t < T.grab) ART.drawHero(P.girl, gx * 2, feet, { dy: hopY('girl'), flip: gx < gxPrev, walk: running });
          if (dp) {
            const [dx, dy] = dp;
            // 被爪子抓着的她：轻轻晃（先画她，爪子盖在她身上）
            if (t >= T.grab) ART.drawHero(P.girl, (dx + ART.CLAW[0]) * 2, (dy + ART.CLAW[1]) * 2 + 30, { ang: Math.sin(t * 8) * 0.15 });
            G.draw(ART.dragon(ART.wingFrame(t, t < T.grab ? 10 : 14)), Math.round(dx) * 2, Math.round(dy) * 2, 2);
          }
        }

        // 淡入淡出
        if (S.phase === 'story') {
          if (t < T.fade) ART.fade(1 - t / T.fade, W, G.H);
          else if (t >= T.end) ART.fade((t - T.end) / T.fade, W, G.H);
        } else if (S.phase === 'title' && S.pt < T.fade) ART.fade(1 - S.pt / T.fade, W, G.H);

        // ---- 文字 ----
        for (const f of S.floats) G.text(f.text, f.x * 2, f.y * 2, { color: f.c, align: 'center', shadow: '#1b1433' });
        const head = feet - 40;
        if (S.phase === 'story') {
          if (S.bubbles.girl) {
            const dp = dragonPos(t, d);
            const gx = t >= T.grab && dp ? (dp[0] + ART.CLAW[0]) * 2 : girlX(t, W2) * 2, gyH = t >= T.grab && dp ? (dp[1] + ART.CLAW[1]) * 2 - 10 : head;
            G.UI.bubble(S.bubbles.girl.text, gx, Math.max(40, gyH));
          }
          if (S.bubbles.boy) G.UI.bubble(S.bubbles.boy.text, boyX(t, W2) * 2, head + hopY('boy'));
          drawCaption(t);
        }

        const blink = Math.floor(G.t * 2.5) % 2 === 0;
        if (S.phase === 'start') {
          const ty = Math.max(70, Math.round(G.H * 0.22));
          ART.logo(TEXT.titleTop, ty - 22, '#ffffff', 1, '#ffffff');
          ART.logo(TEXT.title, ty, '#ff4d6d', 2, '#ffb3c6');
          if (blink) G.text('TAP TO START', W / 2, feet + 22, { color: '#ffffff', align: 'center', shadow: '#2a5a2a' });
          G.text('(记得打开声音哦)', W / 2, G.H - 22, { color: '#ffffff', align: 'center', shadow: '#2a5a2a' });
          G.text('v' + G.VERSION, W - 4, G.H - 10, { color: '#ffffff', align: 'right' });   // 版本号：确认手机上是不是最新版
        } else if (S.phase === 'title') {
          const drop = (t0, ty) => Math.round(-40 + (ty + 40) * G.ease.outBounce(G.clamp((S.pt - t0) / 0.8, 0, 1)));
          ART.logo('LOVE', drop(0.3, 34), '#ff4d6d', 3, '#ffb3c6');
          ART.logo('QUEST', drop(0.55, 62), '#ffffff', 2, '#ffd1dc');
          if (S.pt > 1.3) G.text('~ ' + TEXT.title + ' ~', W / 2, 86, { color: '#ffb3c6', align: 'center', shadow: '#1b1433' });
          if (S.pt > 1.5) {
            const on = S.leaving ? Math.floor(G.t * 12) % 2 : blink;
            // 文字放在副标题和他的头顶之间；屏幕矮的时候省掉 TAP TO START，保证不挡住人
            const y2 = Math.min(148, feet - 60), y1 = y2 - 16, ty = y1 - 20;
            if (on && ty >= 100) G.text('TAP TO START', W / 2, ty, { color: '#ffffff', align: 'center', shadow: '#1b1433' });
            G.text('点击开启', W / 2, y1, { color: '#ffd23f', align: 'center', shadow: '#1b1433', wave: true });
            G.text('解救老婆大人的冒险旅程', W / 2, y2, { color: '#ffd23f', align: 'center', shadow: '#1b1433', wave: true });
          }
        }
      },

      // 开始页：松手开始（这次点击同时解锁音频）；剧情中点击无效；最后的标题页点击进入「我们的家」
      up() {
        if (S.phase === 'start') {
          A.unlock();
          A.play('start');
          A.startBgm('love');
          S.phase = 'story';
          S.t = 0;
          return;
        }
        if (S.phase === 'title' && S.pt > 1.5 && !S.leaving) {
          S.leaving = 0.0001;
          A.play('coin');
          G.flash = 0.4;
        }
      },
      _state: S,
    };
  };
})();
