/* 公共美术 + 游戏进度：角色图、恶龙、爱心 / 玫瑰 / 花架 / 小木屋等各场景共用的画法
   场景都画在一半分辨率的画布上再放大 2 倍；角色画在原分辨率上（32x41，脚底在第 39 行） */
(function () {
  const HOUSE_X = 0, N_ORN = 20;
  const ROSES = ['#e23b4b', '#ff4d6d', '#ff8fb3', '#ffffff', '#c2185b'];   // 玫瑰的颜色：红、玫红、粉、白、深玫红
  const BULBS = ['#ff4d6d', '#ffb3c6', '#ffffff', '#ffd23f'];
  const treeH = gy => G.clamp(gy - 52, 38, 72);

  // ================= 游戏进度（家里找装备、路上升级、打恶龙都读写这里） =================
  G.resetGame = () => {
    G.GAME = {
      gear: new Set(),   // 家里找到的装备 id
      road: new Set(),   // 路上已经互动过的东西 id
      weapon: 0,         // 弹弓等级：0 没有 / 1 弹弓 / 2 羽毛弹 / 3 三连发
      atk: 10,            // 每发伤害
      hpBonus: 0,        // 额外生命
      special: false,    // 是否捡到了特殊道具（小恶魔发箍）
    };
  };
  G.resetGame();
  G.maxHp = () => 30 + G.GAME.hpBonus;   // 每 10 点 = 一颗心
  G.WEAPON_NAMES = ['', '弹弓', '羽毛弹', '爱心三连发'];

  // ================= 角色图 =================
  function loadImg(src) { const i = new Image(); i.src = src; return i; }
  let SPR = null;
  function sprites() {
    if (SPR) return SPR;
    SPR = {
      // 换图后把 v 加 1
      boy: loadImg('assets/hero_boy.png?v=1'),
      boySit: loadImg('assets/hero_boy_sit.png?v=2'),     // 侧面坐在椅子上（朝左，连椅子一起），隐藏结局里坐着看花
      chair: loadImg('assets/chair.png?v=1'),             // 同一把椅子（单独），搬着走和刚放下时用
      girl: loadImg('assets/hero_girl.png?v=1'),
      girlBoss: loadImg('assets/hero_girl_boss.png?v=1'),
      girlAngel: loadImg('assets/hero_girl_angel.png?v=1'),
      star: G.makeSprite(outlined(BIG_HEART, 'k'), { r: '#ff4d6d', w: '#ffe0e8', o: '#c2185b', k: '#4a0a1e' }),
      bgTree: pine(8, 14),
    };
    return SPR;
  }
  const ready = img => img && (img.getContext || (img.complete && img.naturalWidth));

  // 在原分辨率上画角色：sx 为中心 x，ground 为脚底 y；o: { flip, dy, walk, ang 以脚底为支点的倾斜, scale, white 受击时变白 }
  function drawHero(img, sx, ground, o = {}) {
    if (!ready(img)) return;
    const s = o.scale || 1, bob = o.walk ? -(Math.floor(G.t * 8) % 2) : 0, c = G.ctx;
    c.save();
    c.translate(Math.round(sx), Math.round(ground + (o.dy || 0) + bob));
    if (o.ang) c.rotate(o.ang);
    if (o.flip) c.scale(-1, 1);
    c.drawImage(o.white ? whiteOf(img) : img, -16 * s, -40 * s, 32 * s, 41 * s);
    const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x * s, y * s, w * s, h * s); };
    // 墨镜（盖在眼睛上）
    if (o.shades && !o.white) {
      R(-6, -20, 5, 3, '#14101e'); R(3, -20, 5, 3, '#14101e'); R(-1, -20, 4, 1, '#14101e');
      R(-5, -20, 2, 1, '#7aa8ff'); R(4, -20, 2, 1, '#7aa8ff');
    }
    // 手里捧着一束玫瑰
    if (o.flowers && !o.white) {
      const hx = 9;
      R(hx - 1, -10, 2, 3, '#3a8a3a');
      R(hx - 3, -14, 7, 2, '#fff0f5'); R(hx - 2, -12, 5, 2, '#ffd1dc');
      R(hx - 5, -14, 2, 1, '#4caf50'); R(hx + 5, -14, 2, 1, '#4caf50');
      R(hx - 4, -17, 3, 3, '#ff4d6d'); R(hx, -18, 3, 3, '#e8174a'); R(hx + 3, -16, 3, 3, '#ff8fb3'); R(hx - 1, -15, 3, 2, '#ffb3c6');
      R(hx - 3, -16, 1, 1, '#ffd1dc'); R(hx + 1, -17, 1, 1, '#ff8fb3'); R(hx + 4, -15, 1, 1, '#ffd1dc');
    }
    // 手里拿着一朵玫瑰
    if (o.rose && !o.white) {
      R(8, -16, 1, 8, '#3a8a3a'); R(9, -12, 2, 1, '#4caf50'); R(6, -11, 2, 1, '#4caf50');
      R(7, -19, 3, 3, '#e8174a'); R(6, -18, 1, 2, '#c2185b'); R(10, -18, 1, 2, '#c2185b'); R(8, -19, 1, 1, '#ff8fb3');
    }
    // 两行眼泪往下流
    if (o.tears && !o.white) {
      for (const ex of [-4, 5]) {
        R(ex, -18, 1, 2, '#7cc8ff');
        for (let i = 0; i < 2; i++) {
          const p = (G.t * 1.8 + i * 0.5) % 1;
          R(ex + (ex < 0 ? -1 : 1) * Math.round(p * 3), -16 + Math.round(p * 12), 1, 2, '#7cc8ff');
        }
      }
    }
    c.restore();
  }

  // 一朵玫瑰（x, y：花茎最下面），s 放大倍数
  function rose(x, y, s = 1) {
    const R = (a, b, w, h, col) => G.rect(Math.round(x + a * s), Math.round(y + b * s), w * s, h * s, col);
    R(0, -8, 1, 8, '#3a8a3a'); R(1, -5, 2, 1, '#4caf50'); R(-2, -4, 2, 1, '#4caf50');
    R(-1, -11, 3, 3, '#e8174a'); R(-2, -10, 1, 2, '#c2185b'); R(2, -10, 1, 2, '#c2185b'); R(0, -11, 1, 1, '#ff8fb3');
  }

  // 灰色敞篷跑车（车头朝左）。x：车头，y：地面；riders(dy) 在座椅和车身之间画坐在车里的人
  function drawCar(x, y, t, moving, riders) {
    const dy = moving && Math.floor(t * 6) % 3 === 0 ? -1 : 0;
    const R = (a, b, w, h, col) => G.rect(Math.round(x + a), Math.round(y + b + dy), w, h, col);
    G.rect(Math.round(x + 2), Math.round(y - 2), 62, 2, 'rgba(20,10,30,0.25)');   // 影子
    // 座椅靠背
    R(28, -22, 4, 8, '#3a2030'); R(53, -22, 4, 8, '#3a2030');
    if (riders) riders(dy);
    // 挡风玻璃
    for (let j = 0; j < 8; j++) R(14 + (j >> 1), -16 - j, 2, 1, j === 7 ? '#3a3040' : '#a8e4fa');
    R(13, -16, 1, 1, '#3a3040');
    // 车身
    R(-2, -12, 3, 5, '#6a6e78');
    R(0, -16, 64, 9, '#8a8f99');
    R(54, -19, 10, 3, '#8a8f99'); R(54, -19, 10, 1, '#c4c8d0');
    R(0, -16, 54, 1, '#c4c8d0'); R(2, -13, 60, 1, '#b0b4bc');
    R(0, -8, 64, 1, '#4a4e58');
    R(32, -15, 1, 7, '#5e626c'); R(35, -13, 3, 1, '#e8eaee');
    R(16, -19, 3, 3, '#8a8f99');                       // 后视镜
    R(-2, -14, 3, 2, '#fff6b0');                       // 车灯
    R(62, -17, 2, 3, '#ff4d4d');                       // 尾灯
    // 轮子（转起来）
    for (const wx of [12, 50]) {
      G.circle(Math.round(x + wx), Math.round(y - 7 + dy), 7, '#3a3c44');
      G.circle(Math.round(x + wx), Math.round(y - 6), 6, '#1b1433');
      G.circle(Math.round(x + wx), Math.round(y - 6), 3, '#c8c0d0');
      const a = -t * (moving ? 14 : 0);
      G.rect(Math.round(x + wx + Math.cos(a) * 2) - 1, Math.round(y - 6 + Math.sin(a) * 2) - 1, 2, 2, '#1b1433');
    }
  }
  // 整张图变成纯白的剪影（受击闪白用）
  const whiteCache = new Map();
  function whiteOf(img) {
    let w = whiteCache.get(img);
    if (w) return w;
    w = G.makeCanvas(img.width, img.height);
    const x = w.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, w.width, w.height);
    whiteCache.set(img, w);
    return w;
  }

  // 花架顶上的大爱心：玫红 + 右下深色阴影 + 左上高光，外面自动加一圈深色描边
  const BIG_HEART = [
    '..rrr...rrr..',
    '.rrrrr.rrrro.',
    'rrwwrrrrrrroo',
    'rrwrrrrrrrroo',
    'rrrrrrrrrrroo',
    '.rrrrrrrrroo.',
    '..rrrrrrroo..',
    '...rrrrroo...',
    '....rrroo....',
    '.....roo.....',
    '......o......',
  ];
  function outlined(rows, ch) {
    const h = rows.length + 2, w = rows[0].length + 2;
    const at = (x, y) => (rows[y - 1] || '')[x - 1] || '.';
    const out = [];
    for (let y = 0; y < h; y++) {
      let r = '';
      for (let x = 0; x < w; x++) {
        const c = at(x, y);
        r += c !== '.' ? c : [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy) !== '.') ? ch : '.';
      }
      out.push(r);
    }
    return out;
  }

  // 心形判断：x、y 归一化到大约 [-1.15, 1.15]、[-1, 1.25]
  const inHeart = (x, y) => { const a = x * x + y * y - 1; return a * a * a - x * x * y * y * y <= 0; };

  // 爱心造型的盆栽花架（按高度缓存）：心形的绿叶 + 细杆 + 粉色花盆；同时算好玫瑰 / 缎带 / 小灯的位置
  const fancyCache = {};
  function fancyTree(h) {
    if (fancyCache[h]) return fancyCache[h];
    const w = 46, c = G.makeCanvas(w, h), x = c.getContext('2d');
    const cx = w / 2, potH = 8, hh = Math.round((h - potH) * 0.78);
    const col = ['#14482f', '#1f6a43', '#2f8a55', '#4fae6c'];
    const inside = (i, j) => inHeart((i + 0.5 - cx) / (w / 2 - 1) * 1.16, 1.24 - (j + 0.5) / hh * 2.28);
    // 细杆 + 花盆（盆沿、盆身、爱心图案）
    G.rect(cx - 1, hh - 3, 2, h - potH - hh + 3, '#6e4630', x);
    G.rect(cx - 1, hh - 3, 1, h - potH - hh + 3, '#8a5a3c', x);
    const py = h - potH;
    G.rect(cx - 9, py, 18, 2, '#4a0a1e', x);
    G.rect(cx - 8, py, 16, 1, '#ff8fb3', x);
    for (let j = 2; j < potH; j++) {
      const hw = 7 - Math.floor(j / 3);
      G.rect(cx - hw - 1, py + j, hw * 2 + 2, 1, '#4a0a1e', x);
      G.rect(cx - hw, py + j, hw * 2, 1, '#e0607e', x);
      G.rect(cx - hw, py + j, 2, 1, '#ff8fb3', x);
    }
    G.rect(cx - 2, py + 3, 1, 1, '#ffffff', x); G.rect(cx, py + 3, 1, 1, '#ffffff', x);
    G.rect(cx - 2, py + 4, 3, 1, '#ffffff', x); G.rect(cx - 1, py + 5, 1, 1, '#ffffff', x);
    // 心形绿叶：描边 + 叶片纹理 + 左右两瓣各自的高光
    for (let j = 0; j < hh; j++) {
      for (let i = 0; i < w; i++) {
        if (!inside(i, j)) continue;
        const edge = !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1);
        let k = 1;
        if (!edge) {
          const lx = i < cx ? cx * 0.5 : cx * 1.5, d = Math.hypot(i - lx + 3, j - hh * 0.22);
          k = d < 5 ? 3 : d < 10 ? 2 : 1;
          if ((i * 3 + j * 5) % 7 === 0 || (i + j * 2) % 11 === 0) k = Math.max(0, k - 1);
          if (j > hh * 0.62 && (i + j) % 2) k = Math.min(k, 1);
        }
        G.rect(i, j, 1, 1, col[edge ? 0 : k], x);
      }
    }
    const d = x.getImageData(0, 0, w, h).data, spans = [];
    for (let y = 0; y < h; y++) spans.push(rowSpan(d, w, y));

    // 玫瑰的位置：心形里面错开的网格，打乱顺序（插的时候东一朵西一朵）
    let spots = [];
    for (let j = 3, r = 0; j < hh - 4; j += 4, r++) {
      for (let i = 2 + (r % 2) * 3; i < w - 3; i += 6) {
        if (inside(i - 2, j) && inside(i + 3, j) && inside(i, j - 2) && inside(i, j + 4)) spots.push([i, j]);
      }
    }
    spots = spots.map((s, i) => [s, (i * 7) % spots.length]).sort((p, q) => p[1] - q[1]).map(s => s[0]).slice(0, N_ORN);

    // 两条斜着绕过心形的粉色缎带
    const tinsel = [];
    for (const f of [0.38, 0.66]) {
      const y0 = Math.round(f * hh);
      for (let i = 0; i < w; i++) {
        const y = y0 - 4 + Math.round(i / w * 8);
        if (inside(i, y) && inside(i, y + 1)) tinsel.push([i, y]);
      }
    }
    const lights = [];
    for (let j = 2; j < hh - 2; j += 3) {
      for (let i = 1 + (j * 3) % 5; i < w; i += 5) if (inside(i, j) && inside(i, j + 1)) lights.push([i, j]);
    }
    return (fancyCache[h] = { c, w, h, hh, spots, tinsel, lights });
  }

  // 远处的小松树剪影（带一点积雪）
  function pine(w, h) {
    const c = G.makeCanvas(w, h), x = c.getContext('2d');
    const cx = w / 2, b = h - 2;
    G.rect(cx - 1, b, 2, 2, '#2a1638', x);
    for (const [a, z, w0, w1] of [[0, 0.45, 0, 0.3], [0.25, 0.72, 0.12, 0.4], [0.5, 1, 0.18, 0.5]]) {
      const y0 = Math.round(a * b), y1 = Math.round(z * b);
      for (let y = y0; y < y1; y++) {
        const k = (y - y0) / Math.max(1, y1 - y0 - 1), hw = Math.max(1, Math.round((w0 + (w1 - w0) * k) * w));
        G.rect(cx - hw, y, hw * 2, 1, '#2a1638', x);
        G.rect(cx - hw, y, Math.max(1, Math.round(hw * 0.5)), 1, '#3a2050', x);
        if (y === y1 - 1) { G.rect(cx - hw, y, 1, 1, '#a080b8', x); G.rect(cx + hw - 1, y, 1, 1, '#a080b8', x); }
      }
    }
    return c;
  }

  // 玫瑰丛：圆鼓鼓的一团绿叶，n 朵玫瑰（n = 0 时不画，由外面单独画，方便一朵朵摘掉）
  function bushSpots(w, h, n) {
    const out = [];
    for (let k = 0; out.length < n && k < 60; k++) {
      const x = 2 + (k * 37) % (w - 5), y = 2 + (k * 23) % (h - 5);
      const fx = (x + 1 - w / 2) / (w / 2), fy = (h - y - 1) / h;
      if (fx * fx + fy * fy < 0.6 && !out.some(([a, b]) => Math.abs(a - x) < 4 && Math.abs(b - y) < 3)) out.push([x, y]);
    }
    return out;
  }
  function bush(w, h, n) {
    const c = G.makeCanvas(w, h), x = c.getContext('2d');
    const inside = (i, j) => {
      const fx = (i + 0.5 - w / 2) / (w / 2), fy = (h - j - 0.5) / h;
      return fx * fx + fy * fy <= 1 - ((i * 7 + j * 3) % 5 === 0 ? 0.12 : 0);
    };
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        if (!inside(i, j)) continue;
        const edge = !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1);
        const hl = i < w * 0.45 && j < h * 0.45;
        G.rect(i, j, 1, 1, edge ? '#14482f' : (i * 3 + j * 5) % 7 === 0 ? '#1f6a43' : hl ? '#4fae6c' : '#2f8a55', x);
        if (edge && j < h * 0.4 && (i + j) % 3 === 0) G.rect(i, j, 1, 1, '#ffffff', x);   // 叶子上的一点积雪
      }
    }
    for (const [i, j] of bushSpots(w, h, n)) drawRose(i, j, ROSES[(i + j) % 3], x);
    return c;
  }
  function drawRose(x, y, c, cx = G.ctx) {
    G.rect(x, y, 2, 2, c, cx);
    G.rect(x, y, 1, 1, c === '#ffffff' ? '#ffe0e8' : '#ffb3c6', cx);
    G.rect(x + 1, y + 1, 1, 1, c === '#ffffff' ? '#f0c4d0' : '#8e2232', cx);
  }

  // 某一行图形的左右边界
  function rowSpan(data, w, y) {
    let l = -1, r = -1;
    for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]) { if (l < 0) l = x; r = x; }
    return [l, r];
  }

  // 2x2 抖动的像素风淡入淡出（在原分辨率上画，所以每格 2px）
  const FADE = [1, 2, 3].map(l => {
    const c = G.makeCanvas(4, 4), x = c.getContext('2d'), B = [[0, 2], [3, 1]];
    x.fillStyle = '#000';
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (B[j][i] < l) x.fillRect(i * 2, j * 2, 2, 2);
    return c;
  });
  function fade(k, w, h) {
    const l = Math.round(G.clamp(k, 0, 1) * 4);
    if (!l) return;
    const c = G.ctx;
    c.fillStyle = l >= 4 ? '#000' : c.createPattern(FADE[l - 1], 'repeat');
    c.fillRect(0, 0, w, h);
  }

  // hl：字顶那一排高光的颜色
  function logo(s, y, col, scale, hl) {
    const cx = G.W / 2, o = { scale, align: 'center' };
    [[-1, 0], [1, 0], [0, -1], [0, 1], [0, scale], [-1, scale], [1, scale]].forEach(([dx, dy]) =>
      G.text(s, cx + dx, y + dy, Object.assign({}, o, { color: '#2a0a1e' })));
    G.text(s, cx, y, Object.assign({}, o, { color: col }));
    G.ctx.save();
    G.ctx.beginPath();
    G.ctx.rect(0, y, G.W, scale);
    G.ctx.clip();
    G.text(s, cx, y, Object.assign({}, o, { color: hl }));
    G.ctx.restore();
  }

  // 3x3 的小爱心（彩灯、墙纸、花环都用它）
  function tinyHeart(x, y, c, cx = G.ctx) {
    G.rect(x, y, 1, 1, c, cx); G.rect(x + 2, y, 1, 1, c, cx);
    G.rect(x, y + 1, 3, 1, c, cx); G.rect(x + 1, y + 2, 1, 1, c, cx);
  }

  // 雪夜里的小木屋（开场和「门口看烟花」共用）：情人节的装饰——爱心彩灯、粉色百叶窗、门上的爱心花环
  const WIN = { x: 8, y: -24, w: 18, h: 13 };
  function drawHouse(cam, gy, doorOpen, melted) {
    const x = HOUSE_X - cam, blink = Math.floor(G.t * 3);

    // 窗户和门透出的暖光洒在雪地上
    for (const [lx, lw] of [[WIN.x - 2, WIN.w + 4], [35, 17]]) {
      for (let j = 1; j < 7; j++) {
        for (let i = 0; i < lw; i++) if ((i + j) % 2 === 0 && (j < 4 || (i + j) % 4 === 0)) G.rect(x + lx + i, gy + j, 1, 1, '#fff0e8');
      }
    }

    // 砖砌烟囱 + 一颗颗爱心形的炊烟
    const cx = x + 40;
    G.rect(cx, gy - 50, 7, 16, '#8a4a3a');
    for (let r = 0; r < 5; r++) {
      const yy = gy - 48 + r * 3;
      G.rect(cx, yy, 7, 1, '#6a3628');
      G.rect(cx + (r % 2 ? 2 : 5), yy - 2, 1, 2, '#6a3628');
    }
    G.rect(cx - 1, gy - 52, 9, 3, '#ffffff');
    G.rect(cx + 1, gy - 49, 2, 1, '#ffffff');
    for (let k = 0; k < 4; k++) {
      const p = (G.t * 0.4 + k / 4) % 1;
      if (p > 0.85 && Math.floor(G.t * 20) % 2) continue;
      const sx = cx + 2 + Math.round(Math.sin(p * 6 + k) * 3), sy = gy - 55 - Math.round(p * 20);
      if (k % 2) tinyHeart(sx, sy, p > 0.5 ? '#ffd1dc' : '#ffb3c6');
      else G.rect(sx, sy, p > 0.5 ? 3 : 2, 2, '#c8b4d0');
    }

    // 原木墙 + 石头地基
    const wx = x + 2, ww = 56;
    for (let y = gy - 30; y < gy - 3; y += 3) {
      G.rect(wx, y, ww, 3, '#8a5a3c');
      G.rect(wx, y, ww, 1, '#a8714a');
      G.rect(wx, y + 2, ww, 1, '#6f4630');
      for (const ex of [wx - 1, wx + ww - 1]) { G.rect(ex, y, 2, 3, '#c8a070'); G.rect(ex, y + 1, 2, 1, '#a07850'); }
    }
    G.rect(wx - 1, gy - 3, ww + 2, 3, '#7a5f8a');
    G.rect(wx - 1, gy - 3, ww + 2, 1, '#9a80a8');
    for (let i = 0; i < ww + 2; i += 5) G.rect(wx - 1 + i, gy - 2, 1, 2, '#5a4570');

    // 瓦片屋顶 + 积雪
    for (let i = 0; i < 20; i++) {
      const w = 64 - i * 3, rx = x - 2 + i * 1.5, ry = gy - 31 - i;
      G.rect(rx, ry, w, 1, i % 2 ? '#7a2e4a' : '#8e2f52');
      for (let k = (i % 2) * 2; k < w; k += 4) G.rect(rx + k, ry, 1, 1, '#5e2240');
      if (i >= 13) G.rect(rx, ry, w, 1, i === 13 ? '#f6e8f4' : '#ffffff');
      else { const s = 2 + ((i * 7) % 3); G.rect(rx, ry, s, 1, '#ffffff'); G.rect(rx + w - s, ry, s, 1, '#ffffff'); }
    }
    G.rect(x - 3, gy - 31, 66, 2, '#ffffff');
    G.rect(x - 3, gy - 29, 66, 1, '#e0cce6');
    for (const ix of [1, 4, 58, 61]) G.rect(x + ix, gy - 28, 1, 1 + (ix % 3), '#f6eaff');

    // 屋檐下的爱心彩灯串
    for (let i = 0, k = 0; i < 54; i += 5, k++) {
      const ly = gy - 27 + (k % 2);
      G.rect(x + 4 + i, ly - 1, 5, 1, '#2b1d1a');
      tinyHeart(x + 5 + i, ly, (k + blink) % 4 ? BULBS[k % 3] : '#5a3a4a');
    }

    // 窗户：粉色百叶窗、奶油色窗框、暖光玻璃、花箱里的小红花
    const wnx = x + WIN.x, wny = gy + WIN.y;
    for (const sx of [wnx - 5, wnx + WIN.w + 1]) {
      G.rect(sx, wny - 1, 4, WIN.h + 2, '#d0587a');
      for (let j = 1; j < WIN.h; j += 2) G.rect(sx + 1, wny + j, 2, 1, '#a8405e');
    }
    G.rect(wnx - 1, wny - 1, WIN.w + 2, WIN.h + 2, '#f3e6c8');
    G.rect(wnx, wny, WIN.w, WIN.h, '#ffcf8a');
    G.rect(wnx, wny, WIN.w, 3, '#ffe4b0');
    G.rect(wnx - 2, wny + WIN.h + 1, WIN.w + 4, 3, '#6f4630');
    G.rect(wnx - 2, wny + WIN.h + 1, WIN.w + 4, 1, '#2f8a55');
    for (const bx of [1, 5, 9, 13, 17]) G.rect(wnx + bx, wny + WIN.h, 2, 1, bx % 2 ? '#ff4d6d' : '#ffb3c6');

    // 门：门框、木板门、小窗、爱心花环、石阶、壁灯
    const dx = x + 37, dt = gy - 25;
    G.rect(dx - 2, dt - 2, 17, 24, '#f3e6c8');
    if (doorOpen) {
      G.rect(dx, dt, 13, 22, '#ffb38a');
      G.rect(dx, dt, 13, 3, '#ffd2b0');
    } else {
      G.rect(dx, dt, 13, 22, '#7a4a2c');
      for (let i = 3; i < 13; i += 3) G.rect(dx + i, dt, 1, 22, '#5e3820');
      G.rect(dx + 4, dt + 2, 5, 3, '#ffcf8a');
      G.rect(dx + 10, dt + 13, 2, 2, '#ffd23f');
      // 爱心花环：一圈心形的红玫瑰 + 白色蝴蝶结
      const hx = dx + 2, hy = dt + 7;
      for (let j = 0; j < 9; j++) {
        for (let i = 0; i < 9; i++) {
          const inO = inHeart((i + 0.5 - 4.5) / 4 * 1.16, 1.24 - (j + 0.5) / 9 * 2.3);
          const inI = inHeart((i + 0.5 - 4.5) / 2.2 * 1.16, 1.24 - (j - 1.5) / 5 * 2.3);
          if (inO && !inI) G.rect(hx + i, hy + j, 1, 1, (i + j) % 3 ? '#e23b4b' : '#ff8fb3');
        }
      }
      G.rect(hx + 3, hy - 1, 3, 1, '#ffffff');
      G.rect(hx + 4, hy, 1, 1, '#ffffff');
    }
    G.rect(dx - 3, gy - 3, 19, 3, '#a890b8');
    G.rect(dx - 3, gy - 3, 19, 1, '#ffffff');
    G.rect(x + 52, gy - 21, 4, 1, '#2b2b3a');
    G.rect(x + 53, gy - 20, 3, 4, '#2b2b3a');
    G.rect(x + 54, gy - 19, 1, 2, Math.floor(G.t * 6) % 3 ? '#ffd23f' : '#ffb347');

    // 墙根的雪堆
    for (let i = 0; i < 56; i += 6) if (i < 32 || i > 50) G.rect(x + 1 + i, gy - 2, 5, 2, '#ffffff');

    // 雪人：围着粉色围巾，手里举着一颗爱心
    const sm = x + 80;
    if (melted) {
      // 隐藏结局：雪人化了一半——矮成一堆，头歪着往下塌，帽子滑到一边，胡萝卜耷拉着，地上一摊水
      G.rect(sm - 9, gy, 19, 1, '#d8eef8'); G.rect(sm - 7, gy + 1, 14, 1, '#e4f4fb');
      for (const [y, l, r] of [[-1, 7, 7], [-2, 6, 6], [-3, 5, 5], [-4, 4, 5], [-5, 3, 4], [-6, 2, 4], [-7, 1, 3], [-8, 0, 3], [-9, 0, 2]]) G.rect(sm - l, gy + y, l + r + 1, 1, '#ffffff');
      for (const [px, py] of [[7, -1], [6, -2], [5, -3], [5, -4], [4, -5]]) G.rect(sm + px, gy + py, 1, 1, '#e0cce6');
      G.rect(sm - 7, gy, 1, 1, '#ffffff'); G.rect(sm + 8, gy, 1, 1, '#ffffff');   // 化开的雪
      G.rect(sm, gy - 8, 1, 1, '#1b1433'); G.rect(sm + 2, gy - 7, 1, 1, '#1b1433');   // 眼睛一高一低
      G.rect(sm + 1, gy - 6, 1, 1, '#ff9f1c'); G.rect(sm + 2, gy - 5, 1, 1, '#ff9f1c');   // 耷拉的胡萝卜
      G.rect(sm - 3, gy - 4, 7, 1, '#ff8fb3'); G.rect(sm - 4, gy - 3, 1, 2, '#ff8fb3');   // 松掉的围巾
      G.rect(sm - 1, gy - 2, 1, 1, '#1b1433');
      G.rect(sm - 9, gy - 3, 3, 1, '#5a3d2b'); G.rect(sm - 10, gy - 2, 1, 1, '#5a3d2b');   // 垂下来的手
      G.rect(sm + 6, gy - 1, 4, 1, '#5a3d2b');                                              // 掉在地上的手
      tinyHeart(sm + 10, gy - 3, '#c76a80');                                                // 爱心也掉在地上
      G.rect(sm - 2, gy - 10, 3, 1, '#1b1433'); G.rect(sm + 1, gy - 11, 3, 1, '#1b1433');   // 帽檐：歪着戴在头上
      G.rect(sm - 1, gy - 13, 3, 2, '#1b1433'); G.rect(sm, gy - 15, 3, 2, '#1b1433'); G.rect(sm - 1, gy - 12, 3, 1, '#ff4d6d');
      return;
    }
    G.circle(sm, gy - 4, 4, '#ffffff');
    G.circle(sm, gy - 11, 3, '#ffffff');
    G.rect(sm + 2, gy - 6, 1, 4, '#e0cce6');
    G.rect(sm - 1, gy - 12, 1, 1, '#1b1433');
    G.rect(sm + 1, gy - 12, 1, 1, '#1b1433');
    G.rect(sm, gy - 11, 2, 1, '#ff9f1c');
    G.rect(sm - 2, gy - 10, 1, 1, '#ffb3c6');
    G.rect(sm + 2, gy - 10, 1, 1, '#ffb3c6');
    G.rect(sm - 3, gy - 8, 6, 1, '#ff8fb3');
    G.rect(sm + 1, gy - 7, 1, 2, '#ff8fb3');
    G.rect(sm, gy - 5, 1, 1, '#1b1433');
    G.rect(sm, gy - 3, 1, 1, '#1b1433');
    G.rect(sm - 7, gy - 9, 4, 1, '#5a3d2b');
    G.rect(sm + 4, gy - 10, 3, 1, '#5a3d2b');
    G.rect(sm + 7, gy - 12, 1, 2, '#5a3d2b');
    const beat = Math.floor(G.t * 2.5) % 2;
    tinyHeart(sm + 6, gy - 15 - beat, '#ff4d6d');
    G.rect(sm - 3, gy - 14, 7, 1, '#1b1433');
    G.rect(sm - 2, gy - 17, 5, 3, '#1b1433');
    G.rect(sm - 2, gy - 15, 5, 1, '#ff4d6d');
  }

  // 画插满玫瑰的爱心花架（开场和「我们的家」共用）
  // st: { orn 已插玫瑰数, fresh(i) 是否刚插上, tinsel 缎带铺开进度 0~1, lightsT 亮灯后秒数（-1 未亮）, star 顶上是否有大爱心 }
  function drawTree(tr, cx, baseY, st) {
    const P = sprites(), tx = cx - tr.w / 2, ty = baseY + 1 - tr.h;
    G.draw(tr.c, tx, ty);

    // 粉色缎带：亮灯时从左到右铺开，之后有一道亮光沿着缎带流动
    if (st.lightsT >= 0) {
      const shown = Math.floor(Math.min(1, st.tinsel) * tr.tinsel.length), run = Math.floor(G.t * 14);
      tr.tinsel.slice(0, shown).forEach(([ox, oy]) => {
        G.rect(tx + ox, ty + oy, 1, 1, (ox + run) % 9 === 0 ? '#ffffff' : ox % 2 ? '#ffb3c6' : '#ff8fb3');
      });
    }

    // 玫瑰
    for (let i = 0; i < Math.min(st.orn, tr.spots.length); i++) {
      const [ox, oy] = tr.spots[i];
      if (st.fresh && st.fresh(i)) { G.rect(tx + ox - 1, ty + oy - 1, 4, 4, '#ffffff'); continue; }
      drawRose(tx + ox, ty + oy, ROSES[i % ROSES.length]);
      G.rect(tx + ox - 1, ty + oy + 1, 1, 1, '#4fae6c');   // 一片小叶子
    }

    // 小灯：逐个亮起，各自闪烁，亮的时候带一圈光晕
    if (st.lightsT >= 0) {
      tr.lights.forEach(([ox, oy], i) => {
        if (st.lightsT < i * 0.015) return;
        const on = Math.sin(G.t * 3 + i * 1.7) > -0.2, x = tx + ox, y = ty + oy;
        if (on && i % 3 === 0) {
          G.rect(x - 1, y, 3, 1, '#fff0f4');
          G.rect(x, y - 1, 1, 3, '#fff0f4');
        }
        G.rect(x, y, 1, 1, on ? BULBS[i % 4] : '#2b4a3a');
      });
    }

    // 顶上的大爱心 + 伸缩的光芒 + 周围一闪一闪的小星光
    const starX = cx - 7, starY = ty - 8;
    if (st.star) {
      const pulse = Math.floor(G.t * 3) % 2, L = pulse ? 4 : 3;
      G.rect(cx - 0.5, starY - L - 1, 1, L, '#ff8fb3');
      G.rect(starX - L - 1, starY + 5, L, 1, '#ff8fb3');
      G.rect(starX + 16, starY + 5, L, 1, '#ff8fb3');
      if (pulse) for (const [dx, dy] of [[-2, -2], [16, -2], [-2, 13], [16, 13]]) G.rect(starX + dx, starY + dy, 1, 1, '#ffd1dc');
      G.draw(P.star, starX, starY + (pulse ? 0 : 1));
      tr.lights.forEach(([ox, oy], i) => {
        if (i % 5 || Math.sin(G.t * 2.5 + i * 2.1) < 0.93) return;
        const x = tx + ox + (i % 2 ? 2 : -2), y = ty + oy - 1;
        G.rect(x - 1, y, 3, 1, '#ffffff');
        G.rect(x, y - 1, 1, 3, '#ffffff');
      });
    }
    return { tx, ty, starX, starY };
  }


  // ================= 恶龙（原创造型，朝左；52x42，一半分辨率的像素） =================
  // 先用矢量形状画出来，再把半透明的边缘二值化、颜色归到调色板上，最后描一圈深色边，得到干净的像素画
  const DRAGON_W = 52, DRAGON_H = 42;
  const DPAL = {
    body: '#7a2a8a', dark: '#4e1a5e', light: '#a64ab4', belly: '#f2c27a', bellyD: '#d09a50',
    wing: '#d0506e', wingD: '#8e2a4a', horn: '#f3e2c0', hornC: '#4a3f5c', eye: '#ffd23f', ink: '#1a0a1e', tooth: '#ffffff',
  };
  const WINGS = [
    [[24, 21], [14, 2], [19, 9], [24, 0], [28, 10], [36, 3], [36, 12], [41, 11], [33, 20]],   // 抬起
    [[24, 21], [12, 12], [20, 14], [28, 7], [32, 14], [42, 10], [40, 17], [45, 19], [33, 22]], // 平展
    [[24, 21], [12, 33], [19, 31], [22, 40], [28, 33], [36, 38], [36, 30], [43, 29], [33, 22]], // 压下
  ];
  const dragonCache = {};
  // frame 0~2：翅膀位置；white：受击闪白
  function dragon(frame, white) {
    const key = frame + (white ? 'w' : '');
    if (dragonCache[key]) return dragonCache[key];
    const W = DRAGON_W, H = DRAGON_H, c = G.makeCanvas(W, H), x = c.getContext('2d');
    const ell = (cx, cy, rx, ry, col) => { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill(); };
    const poly = (pts, col) => { x.fillStyle = col; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); };
    const px = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
    // 尾巴：一串越来越细的圆，末端是箭头形
    for (let k = 0; k <= 10; k++) ell(37 + k * 1.3, 28 - k * 1.1 + Math.sin(k * 0.7) * 1.4, 4 - k * 0.3, 4 - k * 0.3, DPAL.body);
    poly([[47, 15], [52, 11], [51, 19]], DPAL.wingD);
    // 后腿
    px(31, 30, 5, 7, DPAL.dark); px(30, 36, 7, 2, DPAL.horn);
    // 身体 + 肚皮
    ell(28, 26, 11, 8, DPAL.body);
    ell(30, 23, 7, 3, DPAL.light);
    ell(25, 29.5, 8, 4.2, DPAL.belly);
    for (const yy of [28, 30, 32]) px(19, yy, 14, 1, DPAL.bellyD);
    // 背上的尖刺
    for (let sx = 21; sx < 37; sx += 4) poly([[sx, 20], [sx + 2, 15], [sx + 4, 20]], DPAL.wingD);
    // 脖子 + 头 + 吻部
    for (let k = 0; k <= 6; k++) ell(20 - k * 1.2, 22 - k * 1.2, 4.6 - k * 0.25, 4.6 - k * 0.25, DPAL.body);
    for (let k = 0; k <= 5; k++) ell(18.5 - k * 1.2, 24 - k * 1.1, 2, 1.6, DPAL.belly);
    ell(10, 13, 6.5, 4.6, DPAL.body);
    ell(4.5, 15, 4.5, 3, DPAL.body);
    ell(9, 11, 4, 1.6, DPAL.light);
    // 角
    poly([[10, 9], [17, 1], [14, 10]], DPAL.hornC);   // 角：深灰紫色（不要白色）
    poly([[7, 9], [9, 2], [10, 10]], DPAL.hornC);
    // 前腿（抓人的爪子在这里）
    px(18, 31, 5, 6, DPAL.body); px(17, 36, 7, 2, DPAL.horn);
    // 近处的翅膀：膜 + 翼骨
    const wg = WINGS[frame];
    poly(wg, DPAL.wing);
    x.strokeStyle = DPAL.wingD; x.lineWidth = 1;
    for (const i of [1, 3, 5, 7]) { x.beginPath(); x.moveTo(27.5, 20.5); x.lineTo(wg[i][0], wg[i][1]); x.stroke(); }
    // 二值化 + 归到调色板
    const pal = Object.values(DPAL).map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    const img = x.getImageData(0, 0, W, H), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 110) { d[i + 3] = 0; continue; }
      const a = d[i + 3] / 255;
      const r = d[i] / a, g = d[i + 1] / a, b = d[i + 2] / a;
      let best = pal[0], bd = 1e9;
      for (const p of pal) { const dd = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (dd < bd) { bd = dd; best = p; } }
      d[i] = best[0]; d[i + 1] = best[1]; d[i + 2] = best[2]; d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    // 五官：嘴缝、牙、眼睛、鼻孔（二值化之后再画，保证是实打实的像素）
    px(1, 16, 9, 1, DPAL.ink);
    px(2, 17, 1, 1, DPAL.tooth); px(5, 17, 1, 1, DPAL.tooth); px(8, 15, 1, 1, DPAL.tooth);
    px(8, 10, 5, 1, DPAL.ink);
    px(9, 11, 3, 2, DPAL.eye); px(9, 11, 1, 2, DPAL.ink);
    px(2, 13, 1, 1, DPAL.ink);
    for (let k = 0; k < 4; k++) px(17 + k * 2, 37, 1, 1, DPAL.ink);
    // 描边
    const out = x.getImageData(0, 0, W, H), o = out.data, on = (a, b) => a >= 0 && b >= 0 && a < W && b < H && d2(a, b);
    const src = new Uint8ClampedArray(o), d2 = (a, b) => src[(b * W + a) * 4 + 3];
    for (let b = 0; b < H; b++) {
      for (let a = 0; a < W; a++) {
        if (d2(a, b)) continue;
        if (on(a + 1, b) || on(a - 1, b) || on(a, b + 1) || on(a, b - 1)) {
          const i = (b * W + a) * 4;
          o[i] = 0x1a; o[i + 1] = 0x0a; o[i + 2] = 0x1e; o[i + 3] = 255;
        }
      }
    }
    x.putImageData(out, 0, 0);
    if (white) {
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = '#ffffff';
      x.fillRect(0, 0, W, H);
    }
    return (dragonCache[key] = c);
  }
  // 扇翅膀：0 → 1 → 2 → 1 → 0 …
  const wingFrame = (t, speed = 8) => [0, 1, 2, 1][Math.floor(t * speed) % 4];
  // 爪子在恶龙图里的位置（抓着她的地方）
  const CLAW = [20, 38];

  // 挂满爱心的小松树（按高度缓存）：四层松针 + 奶白花盆，挂着粉 / 红 / 白的小爱心；返回 { c, w, lights }，小灯在外面每帧画（会闪）
  const pineCache = {};
  function heartPine(h) {
    if (pineCache[h]) return pineCache[h];
    const w = 46, c = G.makeCanvas(w, h), x = c.getContext('2d'), R = (a, b, ww, hh, col) => G.rect(a, b, ww, hh, col, x);
    const cx = w >> 1, potH = 13, py = h - potH;
    // 花盆
    R(cx - 10, py, 20, 3, '#5a3d2b'); R(cx - 9, py, 18, 2, '#fff6e6');
    for (let j = 3; j < potH; j++) {
      const hw = 8 - Math.floor((j - 3) / 4);
      R(cx - hw - 1, py + j, hw * 2 + 2, 1, '#5a3d2b');
      R(cx - hw, py + j, hw * 2, 1, '#f3e6c8');
      R(cx + hw - 2, py + j, 2, 1, '#e0ccae');
    }
    R(cx - 3, py + 4, 2, 1, '#ff6f91'); R(cx + 1, py + 4, 2, 1, '#ff6f91'); R(cx - 3, py + 5, 6, 1, '#ff6f91'); R(cx - 2, py + 6, 4, 1, '#ff6f91'); R(cx - 1, py + 7, 2, 1, '#ff6f91');
    // 四层松针：上面的一层盖住下面一层的顶
    const top = 7, body = py - 4 - top, tiers = [];
    for (let k = 0; k < 4; k++) {
      const t0 = top + Math.round(k * body / 4.4), t1 = t0 + Math.round(body * 0.38);
      tiers.push([t0, Math.min(t1, py - 4), 1 + k * 1.5, 9 + k * 4]);
    }
    R(cx - 2, py - 5, 4, 5, '#5a3d2b'); R(cx - 1, py - 5, 2, 5, '#8a5a3c');
    const owner = (i, j) => {
      for (let k = 0; k < tiers.length; k++) {
        const [t0, t1, a, b] = tiers[k];
        if (j < t0 || j > t1) continue;
        // 底边做成锯齿，像一簇簇松针
        const hw = a + (b - a) * (j - t0) / (t1 - t0);
        if (Math.abs(i + 0.5 - cx) <= hw && !(j >= t1 - 1 && ((i + (j === t1 ? 0 : 1)) % 4 < 2 - (j === t1 ? 0 : 1)))) return k;
      }
      return -1;
    };
    const PAL = ['#0f3a26', '#1f6a43', '#2f8a55', '#4fae6c'];
    for (let j = 0; j < py; j++) for (let i = 0; i < w; i++) {
      const k = owner(i, j);
      if (k < 0) continue;
      if (owner(i - 1, j) < 0 || owner(i + 1, j) < 0 || owner(i, j - 1) < 0 || owner(i, j + 1) < 0) { R(i, j, 1, 1, PAL[0]); continue; }
      const [t0, t1, a, b] = tiers[k], hw = a + (b - a) * (j - t0) / (t1 - t0), rel = (i + 0.5 - cx) / hw;
      let col = rel < -0.3 ? 3 : rel > 0.4 ? 1 : 2;
      if (owner(i, j + 2) > k || j >= t1 - 1) col = 1;           // 每层下沿一道暗色，层次分明
      if (col === 3 && (i + j * 2) % 5 === 0) col = 2;           // 亮面里掺一点松针纹理
      R(i, j, 1, 1, PAL[col]);
    }
    // 挂着的小爱心
    const HC = ['#ff4d6d', '#ffffff', '#ff8fb3', '#e23b4b'];
    const spots = [];
    tiers.forEach(([t0, t1, a, b], k) => {
      const n = k + 1, y = t1 - 4;
      for (let m = 0; m < n; m++) {
        const hw = a + (b - a) * (y - t0) / (t1 - t0) - 3, fx = n === 1 ? 0 : -hw + (2 * hw) * m / (n - 1);
        spots.push([Math.round(cx + fx * 0.85) - 1, y - (m % 2) * 2]);
      }
    });
    spots.forEach(([i, j], n) => tinyHeart(i, j, HC[n % HC.length], x));
    // 小灯：在每层中间错开
    const lights = [];
    tiers.forEach(([t0, t1, a, b], k) => {
      const y = Math.round((t0 + t1) / 2) - 1, hw = a + (b - a) * (y - t0) / (t1 - t0) - 2;
      for (let i = -Math.floor(hw); i <= hw; i += 5) if (!spots.some(([sx, sy]) => Math.abs(sx + 1 - (cx + i)) < 3 && Math.abs(sy + 1 - y) < 3)) lights.push([cx + i, y + (Math.abs(i) % 2)]);
    });
    return (pineCache[h] = { c, w, lights });
  }

  G.ART = {
    sprites, ready, drawHero, drawCar, rose, whiteOf, fancyTree, drawTree, heartPine, treeH, drawHouse, tinyHeart, drawRose, inHeart, bush, bushSpots,
    fade, logo, outlined, dragon, wingFrame, CLAW, DRAGON_W, DRAGON_H, ROSES, BULBS, WIN,
  };
})();
