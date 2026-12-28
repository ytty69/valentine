/* 情人节开场：拆情书 → 她挎着篮子去花园摘玫瑰（他在窗边等）→ 带回家 → 两人一起把玫瑰插满爱心花架 → HAPPY VALENTINE'S
   场景画在一半分辨率的离屏画布上（90px 宽）再放大 2 倍；两个角色和文字画在原分辨率上 */
(function () {
  const TO = '小邹老公';   // 情书信封上的称呼：「给 TO 的情书」，可以改成他的名字或昵称

  // ---------- 剧情时间轴（秒，从拆开情书后开始算） ----------
  const T = {
    walk: 1, pick: 5, picked: 7.6, turn: 7.9, back: 8.2, fadeOut: 12.4,
    inside: 13, deco: 13.8, lights: 17.6, throwStar: 18.6, star: 19, title: 19.4, ready: 20.6,
  };
  const HITS = [5.4, 6.2, 7];
  const CAPTIONS = [
    [0.3, 3, '情人节到啦…'],
    [3, 5.2, '去花园摘几朵最美的玫瑰!'],
    [5.3, 7.9, '就要这几朵!'],
    [8.2, 12.2, '快回家给他一个惊喜~'],
    [13.6, 17.6, '一起把玫瑰插满爱心吧~'],
  ];

  // ---------- 场景布局（世界坐标，半分辨率像素） ----------
  const HOUSE_X = 0, DOOR_X = 44, PICK_X = 155, BUSH_X = 168, WORLD = 224;
  // 花园里的玫瑰丛 [x 中心, 宽, 高]；150~190 留给她要摘的那一丛
  const GARDEN = [[98, 16, 11], [113, 20, 14], [128, 14, 10], [141, 12, 9], [202, 18, 13], [218, 14, 10]];
  const BUSH = [24, 17];   // 她摘的那一丛的宽高
  // 室内：爱心花架居中，两人分站左右（脚踩在花架前一点，有前后层次）
  const IN_TREE_X = 45, IN_GIRL_X = 21, IN_BOY_X = 69, FEET = 5, N_ORN = 20, ORN_GAP = 0.17;
  const treeH = gy => G.clamp(gy - 52, 38, 72);   // 屏幕矮（横屏）时花架也矮一点，顶上的爱心不碰到标题
  const DUSK = ['#1a0b2e', '#2a1042', '#3e1858', '#582266', '#7a2e70'];
  const ROSES = ['#e23b4b', '#ff4d6d', '#ff8fb3', '#ffffff', '#c2185b'];   // 玫瑰的颜色：红、玫红、粉、白、深玫红
  const BULBS = ['#ff4d6d', '#ffb3c6', '#ffffff', '#ffd23f'];
  const BASKET = '#b07a4c', BASKET_D = '#6e4630';

  // ---------- 精灵 ----------
  function loadImg(src) { const i = new Image(); i.src = src; return i; }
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

  // 信封上的爱心火漆
  let sealSpr = null;
  const SEAL = () => sealSpr || (sealSpr = G.makeSprite(outlined([
    '.rr.rr.',
    'rwrrrrr',
    'rrrrrrr',
    '.rrrrr.',
    '..rrr..',
    '...r...',
  ], 'k'), { r: '#e23b4b', w: '#ff8fb3', k: '#4a0a1e' }));

  let SPR = null;
  function sprites() {
    if (SPR) return SPR;
    SPR = {
      // 两套衣服：室内版（毛衣）在屋里用，室外版（外套）在雪地里用；换图后把 v 加 1
      girl: loadImg('assets/girl_in.png?v=1'),
      boy: loadImg('assets/boy_in.png?v=1'),
      girlOut: loadImg('assets/girl_out.png?v=1'),
      boyOut: loadImg('assets/boy_out.png?v=1'),
      star: G.makeSprite(outlined(BIG_HEART, 'k'), { r: '#ff4d6d', w: '#ffe0e8', o: '#c2185b', k: '#4a0a1e' }),
      bgTree: pine(8, 14),
      bush: {},
    };
    for (const [, w, h] of GARDEN) SPR.bush[w + 'x' + h] = bush(w, h, 5 + (w % 4));
    SPR.bigBush = bush(BUSH[0], BUSH[1], 0);
    return SPR;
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
  function drawHouse(cam, gy, doorOpen) {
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
    const sm = x + 70;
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

  G.Intro = function () {
    const A = G.audio, P = sprites();
    const S = { phase: 'gift', gt: 0, open: 0, t: 0, ei: 0, parts: [], floats: [], hops: {}, heartT: 0, leaving: 0, gone: false };
    // 飘落的雪花和花瓣
    const flakes = Array.from({ length: 80 }, (_, i) => ({ x: G.rand(0, 400), y: G.rand(0, 200), v: G.rand(6, 14), ph: G.rand(0, 6), c: i % 4 ? '#ffffff' : G.pick(['#ffb3c6', '#ff8fb3']) }));
    const stars = Array.from({ length: 50 }, () => ({ x: Math.random(), y: Math.random(), p: G.rand(0, 6.28) }));
    const bushRoses = bushSpots(BUSH[0], BUSH[1], 9);
    let wb = null, sky = null, skyKey = '';

    const dims = () => { const H2 = Math.ceil(G.H / 2); return { W2: G.W / 2, H2, gy: Math.round(H2 * 0.74) }; };
    const part = o => S.parts.push(Object.assign({ vx: 0, vy: 0, g: 0, s: 1 }, o));
    const float = (text, x, y) => S.floats.push({ text, x, y, life: 0.9 });
    const hop = (who, dur, h) => { S.hops[who] = { t0: S.t, dur, h }; };
    const hopY = who => {
      const h = S.hops[who];
      if (!h || S.t - h.t0 > h.dur) return 0;
      return -Math.round(Math.sin((S.t - h.t0) / h.dur * Math.PI) * h.h);
    };
    const picks = t => HITS.filter(h => t >= h).length;

    // ---------- 剧情事件（到点触发音效 / 粒子） ----------
    const events = [];
    const at = (t, fn) => events.push({ t, fn });
    for (let t = T.walk; t < T.pick; t += 0.25) at(t, () => A.play('crunch'));
    for (let t = T.back; t < T.fadeOut - 0.4; t += 0.25) at(t, () => A.play('crunch'));
    HITS.forEach((h, n) => at(h, () => {
      const { gy } = dims();
      A.play('pick');
      A.play('ding', n * 2 + 2);
      hop('girl', 0.25, 3);
      for (let i = 0; i < 7; i++) {
        part({ x: BUSH_X - 4 + G.rand(-3, 3), y: gy - 10 + G.rand(-3, 3), vx: G.rand(-30, 20), vy: G.rand(-50, -20), g: 140, life: 0.6, c: G.pick(['#4fae6c', '#ff4d6d', '#ffb3c6']) });
      }
      float('啵!', BUSH_X - 2, gy - 22);
    }));
    at(T.picked, () => {
      const { gy } = dims();
      A.play('jump');
      hop('girl', 0.4, 8);
      for (let i = 0; i < 4; i++) part({ spr: G.SPR.heartS, x: PICK_X + G.rand(-4, 6), y: gy - 18, vx: G.rand(-8, 8), vy: -18, life: 1 });
    });
    // 插玫瑰时只偶尔轻轻跳一下，避免画面一直晃
    for (let i = 0; i < N_ORN; i++) {
      at(T.deco + i * ORN_GAP, () => {
        A.play('ding', i);
        if (i % 5 === 0) hop(i % 10 ? 'boy' : 'girl', 0.35, 4);
      });
    }
    at(T.lights, () => A.play('sparkle'));
    at(T.throwStar, () => { A.play('jump'); hop('girl', 0.45, 12); });
    at(T.star, () => {
      const { gy } = dims();
      A.play('love');
      A.play('sparkle');
      hop('boy', 0.4, 8);
      G.flash = 0.25;
      const top = gy + 1 - treeH(gy) - 2;
      for (let i = 0; i < 20; i++) {
        const a = i / 20 * Math.PI * 2;
        part({ x: IN_TREE_X, y: top, vx: Math.cos(a) * 45, vy: Math.sin(a) * 45, life: 0.7, c: G.pick(['#ff4d6d', '#ffffff', '#ffb3c6']) });
      }
    });
    events.sort((a, b) => a.t - b.t);

    // ---------- 她在每个时刻的状态（世界坐标） ----------
    function girl(t) {
      const roses = picks(t) * 2;
      if (t < T.walk) return { x: DOOR_X, roses, hidden: t < 0.4 };
      if (t < T.pick) {
        const k = (t - T.walk) / (T.pick - T.walk);
        return { x: DOOR_X + (PICK_X - DOOR_X) * k, walk: true, roses };
      }
      // 伸手去摘：每次「啵」之前往花丛那边探一下身子
      if (t < T.turn) return { x: PICK_X + (HITS.some(h => t > h - 0.25 && t < h + 0.1) ? 2 : 0), roses };
      if (t < T.back) return { x: PICK_X, roses, flip: true };
      const k = Math.min(1, (t - T.back) / (T.fadeOut - 0.4 - T.back));
      return { x: PICK_X + (DOOR_X - PICK_X) * k, flip: true, walk: k < 1, roses, hidden: t > T.fadeOut - 0.3 };
    }

    // 在原分辨率上画角色：sx 为屏幕中心 x，ground 为屏幕上的地面 y；roses 有值时手上挎着花篮
    function drawAvatar(img, sx, ground, o = {}) {
      const X = Math.round(sx), f = o.flip ? -1 : 1;
      const r = (ox, oy, w, h, c) => G.rect(f > 0 ? X + ox : X - ox - w, ground + oy, w, h, c);
      const bob = o.walk ? -(Math.floor(S.t * 4) % 2) : 0;
      if (img.complete && img.naturalWidth) G.draw(img, X - 16, ground - 41 + bob + (o.dy || 0), 1, o.flip);
      if (o.roses != null) {
        const by = bob + (o.dy || 0);
        // 提手
        r(10, -19 + by, 1, 6, BASKET_D); r(19, -19 + by, 1, 6, BASKET_D); r(10, -20 + by, 10, 1, BASKET_D);
        // 篮子里的玫瑰（篮身之前画，被篮子挡住下半截）
        for (let i = 0; i < o.roses; i++) {
          const rx = 11 + (i % 3) * 3, ry = -16 - (i >= 3 ? 2 : 0) + by;
          r(rx, ry + 2, 1, 2, '#2f8a55');
          r(rx, ry, 2, 2, ROSES[i % 3]);
          r(rx, ry, 1, 1, '#ffd1dc');
        }
        r(9, -13 + by, 12, 7, BASKET_D);
        r(10, -12 + by, 10, 5, BASKET);
        for (let i = 0; i < 10; i += 2) r(10 + i, -11 + by + (i % 4 ? 1 : 0), 1, 1, BASKET_D);
        r(10, -12 + by, 10, 1, '#d8a878');
        r(14, -10 + by, 2, 2, '#ff4d6d');   // 篮子上的小爱心
      }
    }

    // ---------- 室外 ----------
    function drawOutdoorBg(cam, d) {
      const { W2, H2, gy } = d;
      if (skyKey !== W2 + 'x' + gy) { sky = G.bands(W2, gy, DUSK); skyKey = W2 + 'x' + gy; }
      G.ctx.drawImage(sky, 0, 0);
      for (const s of stars) {
        if (Math.sin(G.t * 3 + s.p) > -0.3) G.rect(Math.floor(s.x * W2), Math.floor(s.y * (gy - 30)), 1, 1, '#ffd1f0');
      }
      const mx = W2 - 20;
      G.circle(mx, 30, 7, '#fff0e0');
      G.rect(mx - 3, 27, 2, 2, '#f0d8d0');
      G.rect(mx + 2, 32, 2, 1, '#f0d8d0');
      for (let i = 0; i < W2; i += 2) {
        const wx = i + cam * 0.25, h = Math.round(18 + Math.sin(wx * 0.06) * 6 + Math.sin(wx * 0.15) * 3);
        G.rect(i, gy - h, 2, h, '#3a1f5a');
        G.rect(i, gy - h, 2, 1, '#a080c0');
      }
      const off = cam * 0.55;
      for (let k = Math.floor(off / 9) - 1; k * 9 - off < W2; k++) {
        G.draw(P.bgTree, k * 9 - off + ((k * 5) & 3), gy - 13 - ((k * 3) & 1));
      }
      G.rect(0, gy, W2, H2 - gy, '#f3e8f3');
      G.rect(0, gy, W2, 1, '#ffffff');
      for (let wx = Math.floor(cam / 6) * 6; wx < cam + W2; wx += 6) {
        G.rect(wx - cam + (wx * 13) % 4, gy + 3 + (wx * 7) % 12, 2, 1, '#e0cce6');
      }
    }

    // 窗户里的他（原分辨率），窗帘和窗格画在他前面
    function drawBoyInWindow(cam, gy) {
      const x0 = (HOUSE_X + WIN.x - cam) * 2, y0 = (gy + WIN.y) * 2, w = WIN.w * 2, h = WIN.h * 2;
      if (x0 + w < 0) return;
      const c = G.ctx;
      c.save();
      c.beginPath();
      c.rect(x0, y0, w, h);
      c.clip();
      G.draw(P.boy, x0 + w / 2 - 16, y0 - 7 + (Math.floor(G.t * 1.5) % 2), 1);
      c.restore();
      for (const cx of [x0, x0 + w - 4]) {
        G.rect(cx, y0, 4, h, '#e0607e');
        G.rect(cx + (cx === x0 ? 3 : 0), y0, 1, h, '#ff8fb3');
        G.rect(cx, y0 + 14, 4, 2, '#ffffff');
      }
    }

    // 花园：白色小栅栏 + 一丛丛玫瑰
    function drawGarden(cam, gy, t) {
      for (let x = 86; x < WORLD; x += 4) {
        const sx = x - cam;
        if (sx < -4 || sx > G.W / 2 + 4) continue;
        G.rect(sx, gy - 9, 2, 9, '#ffffff');
        G.rect(sx, gy - 10, 1, 1, '#ffffff');
        G.rect(sx + 1, gy - 9, 1, 9, '#e0cce6');
      }
      G.rect(86 - cam, gy - 7, WORLD - 86, 1, '#ffffff');
      G.rect(86 - cam, gy - 4, WORLD - 86, 1, '#ffffff');
      for (const [bx, w, h] of GARDEN) G.draw(P.bush[w + 'x' + h], bx - w / 2 - cam, gy - h);
      // 她摘的那一丛：每「啵」一下少两朵
      const bx = BUSH_X - BUSH[0] / 2 - cam, by = gy - BUSH[1];
      const hit = HITS.some(x => t >= x && t - x < 0.15), off = hit ? (Math.floor(t * 40) % 2 ? 1 : -1) : 0;
      G.draw(P.bigBush, bx + off, by);
      bushRoses.slice(picks(t) * 2).forEach(([i, j], n) => drawRose(bx + off + i, by + j, ROSES[n % 3]));
    }

    function drawOutside(t, d) {
      const { gy } = d, h = girl(t);
      // 人物位置先取整，镜头跟着整数走：人物在屏幕上稳定不动，不会和背景错位抖动
      h.x = Math.round(h.x);
      const cam = G.clamp(h.x - Math.round(d.W2 / 2), 0, WORLD - d.W2);
      drawOutdoorBg(cam, d);
      drawHouse(cam, gy, t < T.walk || t > T.fadeOut - 0.6);
      drawGarden(cam, gy, t);
      return { cam, h };
    }

    // ---------- 室内 ----------
    // 亮灯后墙上和地上的暖光：三层半透明暖粉色的阶梯圆
    let halo = null, haloKey = '';
    function getHalo(W2, H2, gy) {
      const key = W2 + 'x' + H2 + 'x' + gy;
      if (halo && haloKey === key) return halo;
      const c = G.makeCanvas(W2, H2), x = c.getContext('2d'), cy = gy - 30;
      x.fillStyle = 'rgba(255,236,240,0.16)';
      for (const r of [42, 31, 20]) {
        for (let y = 0; y < gy; y += 2) {
          const dy = y + 1 - cy, hw = r * r - dy * dy;
          if (hw > 0) { const w = Math.round(Math.sqrt(hw) / 2) * 2; x.fillRect(IN_TREE_X - w, y, w * 2, 2); }
        }
        for (let y = gy; y < H2; y += 2) {
          const dy = (y + 1 - gy - 3) * 4, hw = r * r - dy * dy;
          if (hw > 0) { const w = Math.round(Math.sqrt(hw) / 2) * 2; x.fillRect(IN_TREE_X - w, y, w * 2, 2); }
        }
      }
      halo = c;
      haloKey = key;
      return c;
    }

    const roomOx = d => Math.round((d.W2 - 90) / 2);

    function drawInside(t, d) {
      const { W2, H2, gy } = d;
      const flick = Math.floor(G.t * 10), lit = t >= T.lights;

      // 浅粉色墙纸 + 小爱心暗纹
      G.rect(0, 0, W2, gy, '#f9e1e6');
      for (let y = 2, r = 0; y < gy - 18; y += 7, r++) {
        for (let x = (r % 2) * 4 + 1; x < W2; x += 8) tinyHeart(x, y, '#f0c8d2');
      }
      // 护墙板 + 腰线 + 踢脚线
      G.rect(0, gy - 17, W2, 14, '#c08a5a');
      for (let x = 2; x < W2; x += 14) {
        G.rect(x, gy - 14, 11, 9, '#b07a4c');
        G.rect(x, gy - 6, 11, 1, '#d09a68');
      }
      G.rect(0, gy - 18, W2, 2, '#a06a46');
      G.rect(0, gy - 18, W2, 1, '#ecc08c');
      G.rect(0, gy - 3, W2, 3, '#8a5a3c');

      // 木地板
      G.rect(0, gy, W2, H2 - gy, '#c48a58');
      for (let y = gy + 5, n = 0; y < H2; y += 6, n++) {
        G.rect(0, y, W2, 1, '#b07848');
        for (let x = (n % 2) * 9; x < W2; x += 18) G.rect(x, y - 5, 1, 5, '#b07848');
      }

      // 屏幕比较宽（横屏）时，家具和人物整体居中，墙和地板铺满两边
      G.ctx.save();
      G.ctx.translate(roomOx(d), 0);

      if (lit && (t - T.lights > 0.25 || flick % 2)) G.ctx.drawImage(getHalo(90, H2, gy), 0, 0);

      // 左右两扇窗：窗外下雪，粉色窗帘，窗台上的小蜡烛和一枝玫瑰
      const wy = Math.max(54, gy - 52);
      for (const wx of [3, 71]) {
        G.rect(wx - 1, wy - 1, 18, 20, '#a06a46');
        G.rect(wx, wy, 16, 18, '#2a1042');
        G.rect(wx, wy, 16, 4, '#3e1858');
        for (let i = 0; i < 6; i++) G.rect(wx + 1 + (i * 5 + wx) % 14, wy + Math.floor((G.t * 7 + i * 6) % 17), 1, 1, i % 3 ? '#ffffff' : '#ffb3c6');
        G.rect(wx + 7, wy, 2, 18, '#a06a46');
        G.rect(wx, wy + 8, 16, 1, '#a06a46');
        G.rect(wx, wy + 16, 16, 2, '#ffffff');
        G.rect(wx - 2, wy + 18, 20, 2, '#a06a46');
        G.rect(wx + 11, wy + 14, 2, 4, '#fff6d0');
        G.rect(wx + 11, wy + 13, 1, 1, (flick + wx) % 3 ? '#ffd23f' : '#ff9f1c');
        G.rect(wx + 3, wy + 12, 1, 6, '#2f8a55');
        G.rect(wx + 2, wy + 10, 3, 2, '#e23b4b');
        G.rect(wx + 2, wy + 10, 1, 1, '#ff8fb3');
        for (const cx of [wx - 4, wx + 16]) {
          G.rect(cx, wy - 2, 4, 22, '#ff8fb3');
          G.rect(cx + (cx < wx ? 3 : 0), wy - 2, 1, 22, '#e0607e');
          G.rect(cx, wy + 9, 4, 1, '#ffffff');
        }
        G.rect(wx - 5, wy - 4, 26, 3, '#e0607e');
        G.rect(wx - 5, wy - 2, 26, 1, '#ffd1dc');
      }

      // 两侧墙顶垂下来的爱心挂旗（树亮灯后一起闪）
      const gl = wy - 9;
      for (const [x0, x1] of [[0, 32], [58, 90]]) {
        for (let x = x0; x < x1; x++) {
          const y = gl + Math.round(Math.sin((x - x0) / (x1 - x0) * Math.PI) * 4);
          G.rect(x, y, 1, 1, '#8a5a3c');
          if ((x - x0) % 5 === 2) {
            const c = ['#ff4d6d', '#ffffff', '#ff8fb3'][((x - x0) / 5 | 0) % 3];
            tinyHeart(x - 1, y + 1, lit && (x + Math.floor(G.t * 2)) % 3 === 0 ? '#fff6d0' : c);
          }
        }
      }

      // 大圆地毯（粉色，一圈白色小爱心）
      for (let dy = -5; dy <= 5; dy++) {
        const hw = Math.round(42 * Math.sqrt(1 - (dy / 5.6) ** 2)), y = gy + 6 + dy;
        G.rect(IN_TREE_X - hw, y, hw * 2, 1, '#b8405e');
        if (Math.abs(dy) < 5) {
          const iw = hw - 3;
          G.rect(IN_TREE_X - iw, y, iw * 2, 1, '#e0607e');
          G.rect(IN_TREE_X - iw, y, 1, 1, '#ffd1dc');
          G.rect(IN_TREE_X + iw - 1, y, 1, 1, '#ffd1dc');
        }
      }
      for (let k = -3; k <= 3; k++) tinyHeart(IN_TREE_X + k * 10 - 1, gy + 5, '#ffffff');

      // ---- 爱心花架 ----
      const tr = fancyTree(treeH(gy));
      const n = G.clamp(Math.floor((t - T.deco) / ORN_GAP) + 1, 0, tr.spots.length);
      const { starX, starY } = drawTree(tr, IN_TREE_X, gy, {
        orn: n,
        fresh: i => t - (T.deco + i * ORN_GAP) < 0.1,
        tinsel: lit ? (t - T.lights) / 0.5 : 0,
        lightsT: lit ? t - T.lights : -1,
        star: t >= T.star,
      });
      if (t >= T.star) drawPresents(IN_TREE_X, gy);
      else if (t >= T.throwStar) {
        const p = (t - T.throwStar) / (T.star - T.throwStar);
        const sx = IN_GIRL_X + 4 + (starX - IN_GIRL_X - 4) * p, sy = gy - 8 + (starY - gy + 8) * p - Math.sin(p * Math.PI) * 16;
        G.draw(P.star, sx, sy);
      }

      // 右下角睡觉的小猫（呼吸起伏），脖子上系着粉色蝴蝶结
      const cat = 79, cy = gy + 8, br = Math.floor(G.t * 1.2) % 2;
      G.rect(cat, cy + 2, 10, 3, '#1b1433');
      G.rect(cat + 1, cy + 1 - br, 8, 3, '#ff9f1c');
      G.rect(cat + 1, cy + 3, 9, 1, '#e08e0b');
      G.rect(cat + 1, cy - br, 1, 1, '#ff9f1c');
      G.rect(cat + 3, cy - br, 1, 1, '#ff9f1c');
      G.rect(cat + 2, cy + 2 - br, 1, 1, '#1b1433');
      G.rect(cat + 6, cy + 2 - br, 3, 1, '#ffd27a');
      G.rect(cat + 4, cy + 1 - br, 1, 2, '#ff4d6d');
      G.ctx.restore();
    }

    // 花架下的礼物：爱心巧克力盒、小熊、扎蝴蝶结的礼盒
    function drawPresents(cx, gy) {
      const hx = cx - 15, hy = gy - 4;
      for (let j = 0; j < 7; j++) {
        for (let i = 0; i < 9; i++) {
          if (!inHeart((i + 0.5 - 4.5) / 4.5 * 1.16, 1.24 - (j + 0.5) / 7 * 2.3)) continue;
          const edge = !inHeart((i - 0.5 - 4.5) / 4.5 * 1.16, 1.24 - (j + 0.5) / 7 * 2.3) || !inHeart((i + 1.5 - 4.5) / 4.5 * 1.16, 1.24 - (j + 0.5) / 7 * 2.3) || j === 0;
          G.rect(hx + i, hy + j - 3, 1, 1, edge ? '#4a0a1e' : j < 2 ? '#ff4d6d' : '#e23b4b');
        }
      }
      G.rect(hx + 2, hy - 2, 1, 1, '#ffd1dc');
      G.rect(hx + 3, hy - 3, 3, 1, '#ffd23f');
      // 小熊
      const bx = cx + 6, by = gy - 7;
      G.rect(bx - 1, by - 1, 9, 9, '#3a2014');
      G.rect(bx, by + 3, 7, 5, '#c08a5a');
      G.rect(bx + 1, by, 5, 4, '#c08a5a');
      G.rect(bx, by - 1, 2, 2, '#c08a5a'); G.rect(bx + 5, by - 1, 2, 2, '#c08a5a');
      G.rect(bx + 2, by + 1, 1, 1, '#1b1433'); G.rect(bx + 4, by + 1, 1, 1, '#1b1433');
      G.rect(bx + 3, by + 2, 1, 1, '#5a3020');
      G.rect(bx + 2, by + 4, 3, 2, '#ff8fb3');
      G.rect(bx + 3, by + 5, 1, 1, '#ff4d6d');
      // 礼盒
      const gx = cx - 5, gh = 6, gw = 8, gyy = gy + 3 - gh;
      G.rect(gx - 1, gyy - 1, gw + 2, gh + 1, '#1b1433');
      G.rect(gx, gyy, gw, gh, '#ffffff');
      G.rect(gx + (gw >> 1), gyy, 1, gh, '#ff4d6d');
      G.rect(gx, gyy + (gh >> 1), gw, 1, '#ff4d6d');
      G.rect(gx + (gw >> 1) - 2, gyy - 2, 2, 2, '#ff4d6d');
      G.rect(gx + (gw >> 1) + 1, gyy - 2, 2, 2, '#ff4d6d');
    }

    // ---------- 拆情书的光芒 ----------
    const BR = 42;
    const burstCv = G.makeCanvas(BR * 2, BR), burstCtx = burstCv.getContext('2d');
    const burstImg = burstCtx.createImageData(BR * 2, BR);
    const BURST_COL = [[255, 214, 226], [255, 143, 179]];
    function drawBurst(cx, y, k) {
      const R = BR * k, d = burstImg.data, rot = G.t * 0.5, slot = Math.PI / 13;
      d.fill(0);
      for (let j = 0; j < BR; j++) {
        for (let i = 0; i < BR * 2; i++) {
          const dx = i + 0.5 - BR, dy = BR - j - 0.5, r = Math.hypot(dx, dy);
          if (r > R) continue;
          const ang = Math.atan2(dx, dy), band = (((ang + rot) / slot) % 2 + 2) % 2;
          if (band >= 0.8 || Math.abs(ang) > 1.13) continue;
          const c = BURST_COL[r < R * 0.5 ? 0 : 1], o = (j * BR * 2 + i) * 4;
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
        }
      }
      burstCtx.putImageData(burstImg, 0, 0);
      G.ctx.drawImage(burstCv, Math.round(cx - BR), Math.round(y - BR));
    }

    // ---------- 情书信封 ----------
    function drawEnvelope(d) {
      const { W2, gy } = d, cx = W2 / 2, W = 34, H = 22;
      const wiggle = !S.open && G.t % 2 < 0.3 ? (Math.floor(G.t * 30) % 2 ? 1 : -1) : 0;
      const x = Math.round(cx - W / 2) + wiggle, y = gy + 3 - H;
      const o = S.open, slide = G.clamp((o - 0.15) / 0.45, 0, 1);
      if (o) {
        drawBurst(cx, y, Math.min(1, o / 0.4));
        // 打开的信封盖（朝上翻开的三角形）
        for (let j = 0; j < 12; j++) {
          const hw = Math.round((W / 2) * (1 - j / 12));
          G.rect(cx - hw - 1, y - j - 1, hw * 2 + 2, 1, '#4a0a1e');
          if (hw > 0) G.rect(cx - hw, y - j - 1, hw * 2, 1, '#ffb3c6');
        }
        // 信纸从信封里滑出来：横线 + 一颗爱心
        const ly = y + 2 - Math.round(slide * 18);
        G.rect(x + 3, ly - 1, W - 6, 21, '#4a0a1e');
        G.rect(x + 4, ly, W - 8, 20, '#fffaf4');
        for (let k = 0; k < 3; k++) G.rect(x + 7, ly + 9 + k * 3, W - 14, 1, '#f0c8d2');
        tinyHeart(cx - 1.5, ly + 3, '#ff4d6d');
      }
      // 信封正面：粉色 + 底部的折线
      G.rect(x - 1, y, W + 2, H + 1, '#4a0a1e');
      G.rect(x, y, W, H, '#ffd1dc');
      for (let i = 0; i < W / 2; i++) {
        const yy = y + H - 1 - Math.round(i * 10 / (W / 2));
        G.rect(x + i, yy, 1, 1, '#f0a8bc');
        G.rect(x + W - 1 - i, yy, 1, 1, '#f0a8bc');
      }
      G.rect(x, y + H - 1, W, 1, '#f0a8bc');
      if (!o) {
        // 合着的信封盖 + 爱心火漆
        for (let j = 0; j < 12; j++) {
          const hw = Math.round((W / 2) * (1 - j / 12));
          if (hw <= 0) continue;
          G.rect(cx - hw, y + j, hw * 2, 1, '#ffb3c6');
          G.rect(cx - hw, y + j, 1, 1, '#c8607e');
          G.rect(cx + hw - 1, y + j, 1, 1, '#c8607e');
        }
        G.draw(SEAL(), Math.round(cx - 4.5), y + 8 + (wiggle ? -1 : 0));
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
        const { H2 } = dims();
        for (const f of flakes) {
          f.y += f.v * dt;
          f.x += Math.sin(G.t + f.ph) * 0.1;
          if (f.y > H2) { f.y = -2; f.x = G.rand(0, 400); }
        }
        for (const p of S.parts) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
        S.parts = S.parts.filter(p => p.life > 0);
        for (const f of S.floats) { f.y -= 14 * dt; f.life -= dt; }
        S.floats = S.floats.filter(f => f.life > 0);

        if (S.phase === 'gift') {
          S.gt += dt;
          if (S.open && (S.open += dt) > 1.3) { S.phase = 'story'; S.t = 0; S.parts = []; }
          // 打开后不断有小爱心从信封里飘上来
          if (S.open && S.open < 1 && (S.sparkT = (S.sparkT || 0) - dt) <= 0) {
            S.sparkT = 0.06;
            const { W2, gy } = dims();
            if (Math.random() < 0.4) part({ spr: G.SPR.heartS, x: W2 / 2 + G.rand(-12, 12), y: gy - 22, vx: G.rand(-8, 8), vy: G.rand(-40, -20), life: 0.9 });
            else part({ x: W2 / 2 + G.rand(-10, 10), y: gy - 20, vx: G.rand(-8, 8), vy: G.rand(-50, -25), life: 0.8, c: G.pick(['#ffb3c6', '#fff0f4', '#ffffff']) });
          }
          return;
        }
        S.t += dt;
        while (S.ei < events.length && events[S.ei].t <= S.t) events[S.ei++].fn();
        // 结尾：两人头顶轮流冒出小爱心，往花架的方向飘
        if (S.t > T.title && (S.heartT -= dt) <= 0) {
          S.heartT = 0.8;
          S.heartN = (S.heartN || 0) + 1;
          const { gy } = dims(), left = S.heartN % 2;
          part({ spr: G.SPR.heartS, x: (left ? IN_GIRL_X : IN_BOY_X) + G.rand(-2, 2), y: gy - 18, vx: left ? 5 : -5, vy: -9, life: 2 });
        }
        if (S.leaving && (S.leaving += dt) > 0.4 && !S.gone) {
          S.gone = true;
          G.transition(() => G.Home());
        }
      },

      draw(ctx) {
        const d = dims(), t = S.t;
        if (!wb || wb.width !== d.W2 || wb.height !== d.H2) wb = G.makeCanvas(d.W2, d.H2);
        const main = G.ctx;
        G.ctx = wb.getContext('2d');
        G.ctx.imageSmoothingEnabled = false;

        let cam = 0, h = null;
        const outside = S.phase === 'gift' || t < T.inside;
        if (S.phase === 'gift') {
          drawOutdoorBg(0, d);
          drawEnvelope(d);
        } else if (outside) {
          ({ cam, h } = drawOutside(t, d));
        } else {
          drawInside(t, d);
          cam = -roomOx(d);
        }
        for (const p of S.parts) {
          if (p.life < 0.2 && Math.floor(G.t * 20) % 2) continue;
          if (p.spr) G.draw(p.spr, p.x - cam - 2, p.y - 2);
          else G.rect(p.x - cam, p.y, p.s, p.s, p.c);
        }
        if (outside) {
          for (const f of flakes) G.rect(((f.x - cam * 0.3) % d.W2 + d.W2) % d.W2, f.y, 1, 1, f.c);
        }

        G.ctx = main;
        ctx.drawImage(wb, 0, 0, d.W2 * 2, d.H2 * 2);

        // ---- 原分辨率：角色 ----
        const W = G.W, gy2 = d.gy * 2;
        if (S.phase === 'story') {
          if (outside) {
            drawBoyInWindow(cam, d.gy);
            if (!h.hidden) drawAvatar(P.girlOut, (h.x - cam) * 2, gy2, Object.assign({ dy: hopY('girl') }, h));
          } else {
            const feet = (d.gy + FEET) * 2;
            drawAvatar(P.girl, (IN_GIRL_X - cam) * 2, feet, { dy: hopY('girl') });
            drawAvatar(P.boy, (IN_BOY_X - cam) * 2, feet, { dy: hopY('boy'), flip: true });
          }
        }

        // 淡入淡出盖在角色上面
        if (S.phase === 'gift') fade((S.open - 0.8) / 0.4, W, G.H);
        else if (t < 0.6) fade(1 - t / 0.6, W, G.H);
        else if (t >= T.fadeOut && t < T.inside) fade((t - T.fadeOut) / (T.inside - T.fadeOut), W, G.H);
        else if (t >= T.inside && t < T.inside + 0.6) fade(1 - (t - T.inside) / 0.6, W, G.H);

        // ---- 原分辨率：文字 ----
        for (const f of S.floats) G.text(f.text, (f.x - cam) * 2, f.y * 2, { color: '#ffffff', align: 'center', shadow: '#2a0a1e' });

        if (S.phase === 'gift') {
          if (S.open) return;
          G.text('给' + TO + '的情书', W / 2, Math.max(90, Math.round(G.H * 0.3)), { color: '#ffb3c6', align: 'center', shadow: '#2a0a1e', wave: true });
          if (Math.floor(G.t * 2.5) % 2 === 0) G.text('TAP TO OPEN', W / 2, gy2 + 26, { color: '#2a0a1e', align: 'center' });
          G.text('(记得打开声音哦)', W / 2, G.H - 22, { color: '#a080c0', align: 'center' });
          return;
        }

        drawCaption(t);
        if (t >= T.title) {
          const drop = (t0, ty) => Math.round(-40 + (ty + 40) * G.ease.outBounce(G.clamp((t - t0) / 0.8, 0, 1)));
          const bob = t > T.ready ? Math.round(Math.sin(G.t * 2) * 1.5) : 0;
          logo('HAPPY', drop(T.title, 16) + bob, '#ff4d6d', 3, '#ffb3c6');
          logo("VALENTINE'S", drop(T.title + 0.25, 46) + bob, '#ffffff', 2, '#ffd1dc');
          if (t > T.title + 1) G.text('~ 情人节快乐 ~', W / 2, 72, { color: '#c2185b', align: 'center', shadow: '#fff6f8' });
        }
        if (t >= T.ready) {
          const on = S.leaving ? Math.floor(G.t * 12) % 2 : Math.floor(G.t * 2.5) % 2 === 0;
          if (on) G.text('TAP TO EXPLORE', W / 2, gy2 + 28, { color: '#ffffff', align: 'center', shadow: '#2a0a1e' });
          G.text('点击探索我们的家', W / 2, gy2 + 46, { color: '#8e2242', align: 'center', wave: true });
        }
      },

      // 情书：松手时拆开（这次点击同时解锁音频）
      // 剧情中点击无效，要看完；结尾时松手 = 进入互动页
      up() {
        if (S.phase === 'gift') {
          if (S.open) return;
          A.unlock();
          A.play('pop');
          A.startBgm();
          G.flash = 0.5;
          S.open = 0.0001;
          const { W2, gy } = dims();
          // 火漆上的爱心弹开
          part({ spr: G.SPR.heartS, x: W2 / 2, y: gy - 12, vx: 0, vy: -70, g: 120, life: 0.9 });
          for (let i = 0; i < 30; i++) {
            const a = G.rand(-Math.PI, 0), sp = G.rand(30, 90);
            part({ x: W2 / 2, y: gy - 12, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 60, life: G.rand(0.5, 1), c: G.pick(['#ff4d6d', '#ffffff', '#ffb3c6']) });
          }
          return;
        }
        if (S.t >= T.ready && !S.leaving) {
          S.leaving = 0.0001;
          A.play('coin');
          G.flash = 0.4;
        }
      },
    };
  };
  G.ART = { sprites, fancyTree, drawTree, treeH, drawHouse, tinyHeart, drawRose, inHeart, ROSES, BULBS };
})();
