/* 「我们的家」：她被恶龙抓走了，出发之前先在家里找齐装备
   - 底部左右箭头：按住让他走；点屋里的东西：他会走过去看看
   - 找到全部装备后点大门出发（没找齐时会被拦下来）
   场景画在一半分辨率的离屏画布上再放大 2 倍；角色、文字、按钮画在原分辨率上 */
(function () {
  // ================= 文字都在这里，改这里就行 =================
  const TEXT = {
    welcome: '老婆大人被抓走了！\n出发之前\n找找趁手的装备吧',
    notReady: '没有装备出门太危险了\n准备好再出门吧',
    allFound: '装备齐全！\n准备出发吧！',
    leave: '出发！去把她救回来！',
    topiary: '今天是情人节的…\n等着我，\n我一定把你救回来！',
    dog: '汪汪！\n（小狗也很担心她）',
    sofa: '平时她最喜欢\n窝在这里看电视…',
  };
  // 家里的装备：id、名字、在哪找到的那句话、效果（gear 记在 G.GAME 里，出门打恶龙时生效）
  const GEAR = [
    { id: 'slingshot', name: '弹弓', text: '柜子里翻出一把弹弓！\n【武器】弹弓 Lv1\n可以远程攻击了', apply: g => { g.weapon = Math.max(g.weapon, 1); } },
    { id: 'marbles', name: '弹珠', text: '床底下找到一袋玻璃弹珠！\n【弹药】攻击力 +10', apply: g => { g.atk += 10; } },
    { id: 'pan', name: '平底锅', text: '拿上平底锅当盾牌！\n【防具】生命 +10', apply: g => { g.hpBonus += 10; } },
    { id: 'cape', name: '披风', text: '衣柜里有一件红色披风！\n【防具】生命 +10', apply: g => { g.hpBonus += 10; } },
  ];
  // 装备的小图标（顶栏下面的装备栏、拿到时头上冒出来的都用它）
  const ICON_ROWS = {
    slingshot: ['.kk.....kk.', 'kbhk...khbk', 'kbhkrrrkhbk', 'kbhk.r.khbk', '.kbhkrkhbk.', '..kbhkhbk..', '...kbhbk...', '....kbk....', '....kbk....', '....kbk....', '....kbk....', '....kkk....'],
    marbles: ['....kkkk....', '...kwwppk...', '...kwpppk...', '...kpppPk...', '.kkkkPPkkkk.', 'kwwbbkkwwggk', 'kwbbbkkwgggk', 'kbbbBkkgggGk', 'kbbBBkkggGGk', '.kkkk..kkkk.'],
    pan: ['..kkkkk.......', '.kgggggk......', 'kggdddggk.....', 'kgdddwdgk.....', 'kgdddddgkkkkkk', 'kgdddddgkhhhhk', 'kggdddggkkkkkk', '.kgggggk......', '..kkkkk.......'],
    cape: ['...kkkkkk...', '..kryyyyrk..', '..krrrrrrk..', '.krrrrrrrrk.', '.krrdrrdrrk.', 'krrrdrrdrrrk', 'krrrdrrdrrrk', 'krrdrrrrdrrk', 'kkrrkrrkrrkk', '..kk.kk.kk..'],
  };
  const ICON_PAL = { k: '#1b1433', b: '#8a5a3c', h: '#c08a5c', r: '#e23b4b', d: '#a8283a', y: '#ffd23f', w: '#ffffff',
    p: '#ff8fb3', P: '#d9577f', B: '#2f86c4', g: '#7fe08a', G: '#3aa857', s: '#8a8a9a' };
  const ICON_PAL2 = { pan: { g: '#6a6a7a', d: '#3a3a48', h: '#8a5a3c' }, marbles: { b: '#6cc6f5' } };
  let iconSpr = null;
  const ICONS = () => iconSpr || (iconSpr = Object.fromEntries(Object.entries(ICON_ROWS).map(([k, rows]) => [k, G.makeSprite(rows, Object.assign({}, ICON_PAL, ICON_PAL2[k] || {}))])));

  // ================= 布局（世界坐标，半分辨率像素） =================
  const WORLD = 464, TREE_X = 164, SPEED = 34, FEET = 3;
  const ROOMS = [
    { x0: 0, x1: 98, wall: '#f6e6d6', pat: '#ebd0c0' },                 // 玄关
    { x0: 98, x1: 240, wall: '#f9e1e6', pat: '#f0c8d2' },               // 客厅
    { x0: 240, x1: 320, wall: '#dcefe4', pat: '#c6e2d2', kitchen: true }, // 餐厅
    { x0: 320, x1: 464, wall: '#f5dede', pat: '#ecc8c8' },              // 卧室
  ];
  // 挂在衣架上的外套（按参考图还原）：歪着的弯钩、随意垂下来的蓝外套、里面的白衬衫
  const COAT_ROWS = [
    '.........hhh..........',
    '........h...h.........',
    '............h.........',
    '............h.........',
    '...........h..........',
    '.........hhh..........',
    '......kkkSSSk.........',
    '....kkckbhhhbkkk......',
    '....kkckbkkhbkkdkk....',
    '...kclckhkkkhbdlkk....',
    '...kllcdkdddkkdllck...',
    '..kclllkbkkkkdllllck..',
    '..kllclckkkkdclllllk..',
    '..kllclckkSkkclllllk..',
    '..kllkllkSSkkllclllk..',
    '.kclcdllkSSkcllklllck.',
    '.kllkcllkSSklllkclllk.',
    '.kllkcllkSSklllcklllk.',
    '.kllkcllkSSklllcklllk.',
    'kclckcllkSSklllckcllk.',
    'kllckcclkSSklllckcllck',
    '.kkkkcllkSSkllcccklllk',
    '....klllkksklllcckllck',
    '....klllkkbklllccklcck',
    '....kclckkkklllllkkkk.',
    '.....kkk...kclllck....',
    '............kkkkk.....',
  ];
  const COAT_PAL = { k: '#1a2238', c: '#4a7fc0', l: '#6a9ad6', d: '#2f5a96', s: '#f8f6f0', S: '#d6d2c8', b: '#a0662f', h: '#7a4a2a' };
  let coatSpr = null;
  const COAT = () => coatSpr || (coatSpr = G.makeSprite(COAT_ROWS, COAT_PAL));
  // 侧坐的小柴犬：竖耳朵、红项圈和小铃铛、奶白色胸口、大卷尾巴
  const DOG_ROWS = [
    '...k....k.........',
    '..kok..kok........',
    '..kdokkodk........',
    '..kdlllldk...kkk..',
    '.kolllllook.kowok.',
    '.kooeooeookkooowok',
    '.knnwoooookkooowwk',
    '.kwwwwwoook.kwwook',
    '..kpwwwwokk.koook.',
    '...krryrrllkoook..',
    '...kowwwoolllook..',
    '...kowwwwoollkk...',
    '...kowwwwooodddk..',
    '...koowwwooooddk..',
    '...kooooooooook...',
    '...kwwkwwkkoook...',
    '....kk.kk..kkk....',
  ];
  const DOG_X = 126;
  let dogSpr = null;
  const DOG_PAL = { k: '#2a1a0e', o: '#e0904a', l: '#f2c07a', d: '#a0552a', w: '#fbe9cf', r: '#c0392b', y: '#ffd23f', e: '#1b1209', n: '#1b1209', p: '#ff7a8a' };
  const DOG = () => dogSpr || (dogSpr = G.makeSprite(DOG_ROWS, DOG_PAL));
  const FAIRY = [326, 334, 342, 350, 358, 366, 374, 382, 390, 398, 406, 414, 422, 430, 438, 446, 454];   // 卧室墙上爱心小灯的 x
  // 玄关的柜子和上面的瓶瓶罐罐：[离柜子左边的距离, 宽, 高, 瓶身颜色, 瓶盖颜色]，第一瓶是他拿来喷的香水
  const CAB_X = 69, CAB_W = 25, CAB_H = 17, CAB_STAND = 63;
  const BOTTLES = [[1, 3, 4, '#f3e0c0', '#a89070'], [5, 2, 6, '#b9c0c4', '#5a5a64'], [8, 4, 3, '#fffaf0', '#a89070'], [13, 2, 5, '#6e4630', '#2a1a14'], [16, 3, 3, '#b9c0c4', '#5a5a64'], [20, 2, 7, '#8a5a3c', '#3a2418'], [22, 2, 4, '#fffaf0', '#a89070']];
  const FRIDGE_X = 272;
  const WARD_X = 428, WARD_W = 28, WARD_H = 44, WARD_STAND = 425;
  // 门上的爱心花环、物品头上的提示小爱心
  const WREATH_ROWS = ['.rgr.rgr.', 'g..rwr..g', 'r.......r', 'g.......g', '.r.....r.', '..g...g..', '...r.r...', '....g....'];
  const HINT_ROWS = ['.kk.kk.', 'kppkppk', 'kpwpppk', 'kpppppk', '.kpppk.', '..kpk..', '...k...'];
  let wreathSpr = null, hintSpr = null;
  const WREATH = () => wreathSpr || (wreathSpr = G.makeSprite(WREATH_ROWS, { g: '#2f8a55', r: '#e23b4b', w: '#ffffff' }));
  const HINT = () => hintSpr || (hintSpr = G.makeSprite(HINT_ROWS, { k: '#8e2242', p: '#ff8fb3', w: '#ffffff' }));


  // 樱花盆栽（按高度缓存）：一簇簇圆形的花团叠成圆顶，每团左上亮、右下暗，团与团之间有暗色分界
  const treeCache = {};
  function blossomTree(h) {
    if (treeCache[h]) return treeCache[h];
    const w = 48, c = G.makeCanvas(w, h), x = c.getContext('2d'), R = (a, b, ww, hh, col) => G.rect(a, b, ww, hh, col, x);
    const cx = w >> 1, potH = 13, py = h - potH;
    // 花盆：奶白色，盆沿 + 粉色小爱心（下半截会被礼物挡住，爱心放上面）
    R(cx - 10, py, 20, 3, '#5a3d2b'); R(cx - 9, py, 18, 2, '#fff6e6');
    for (let j = 3; j < potH; j++) {
      const hw = 8 - Math.floor((j - 3) / 4);
      R(cx - hw - 1, py + j, hw * 2 + 2, 1, '#5a3d2b');
      R(cx - hw, py + j, hw * 2, 1, '#f3e6c8');
      R(cx + hw - 2, py + j, 2, 1, '#e0ccae');
    }
    R(cx - 3, py + 4, 2, 1, '#ff6f91'); R(cx + 1, py + 4, 2, 1, '#ff6f91'); R(cx - 3, py + 5, 6, 1, '#ff6f91'); R(cx - 2, py + 6, 4, 1, '#ff6f91'); R(cx - 1, py + 7, 2, 1, '#ff6f91');
    // 花团的位置（像素）：上 2 团、中 3 团、下 4 团，下面的画在前面
    const r = 8, top = Math.max(r, py - 8 - r - 18 - 4);
    const blobs = [[cx, top + 9, 13],
      [cx - 8, top, r], [cx + 8, top, r],
      [cx - 15, top + 9, r], [cx, top + 8, r + 1], [cx + 15, top + 9, r],
      [cx - 18, top + 18, 7], [cx - 6, top + 19, r], [cx + 6, top + 19, r], [cx + 18, top + 18, 7]];
    // 树干：从花冠里伸出来插进盆里
    R(cx - 2, top + 18, 4, py - top - 18, '#5a3d2b'); R(cx - 1, top + 18, 2, py - top - 18, '#8a5a3c'); R(cx - 1, top + 18, 1, py - top - 18, '#a87650');
    const owner = (i, j) => { for (let b = blobs.length - 1; b >= 0; b--) { const [bx, by, br] = blobs[b]; if ((i + 0.5 - bx) ** 2 + (j + 0.5 - by) ** 2 <= br * br) return b; } return -1; };
    const PAL = ['#7a2244', '#c9487a', '#ec79a2', '#ffa9c4', '#ffe0ea'];
    for (let j = 0; j < py; j++) for (let i = 0; i < w; i++) {
      const b = owner(i, j);
      if (b < 0) continue;
      if (owner(i - 1, j) < 0 || owner(i + 1, j) < 0 || owner(i, j - 1) < 0 || owner(i, j + 1) < 0) { R(i, j, 1, 1, PAL[0]); continue; }
      const [bx, by, br] = blobs[b], t = ((i + 0.5 - bx) * 0.8 + (j + 0.5 - by)) / br;   // 左上为负、右下为正
      const seam = owner(i, j - 1) > b || owner(i - 1, j) > b || owner(i + 1, j) > b;
      let k = b === 0 ? 1 : t > 0.45 ? 1 : t > -0.35 ? 2 : 3;
      if (!seam && b && t < -0.7 && (i + 2 * j) % 4 === 0) k = 4;
      if (seam) k = 0;
      R(i, j, 1, 1, PAL[k]);
    }
    // 零星几朵白色小花
    for (const [dx, dy] of [[-9, 2], [7, -3], [14, 8], [-2, 11], [-16, 13], [5, 18], [-7, 20]]) {
      const i = cx + dx, j = top + dy;
      if (owner(i, j) < 1) continue;
      R(i, j - 1, 1, 1, '#ffffff'); R(i - 1, j, 3, 1, '#ffffff'); R(i, j + 1, 1, 1, '#ffffff'); R(i, j, 1, 1, '#ffd23f');
    }
    return (treeCache[h] = c);
  }

  G.Home = function () {
    const A = G.audio, ART = G.ART, P = ART.sprites(), UI = G.UI, GAME = G.GAME;
    const S = {
      t: 0, parts: [], floats: [], hops: {}, bubbles: {}, timers: [],
      boy: { x: 24, flip: false, target: null, pending: null, walking: false, stepT: 0 },
      hold: {}, seen: new Set(), gear: GAME.gear, wag: -99, allShown: false, leaving: false,
      ward: { door: 0, open: false },
      got: null,   // 刚拿到的装备：{ id, t0 }，头上冒出图标
    };
    const D = UI.dialogBox();
    let wb = null;
    const dims = () => { const H2 = Math.ceil(G.H / 2); return { W2: G.W / 2, H2, gy: Math.round(H2 * 0.72) }; };
    const camOf = () => G.clamp(Math.round(S.boy.x) - Math.round(G.W / 4), 0, WORLD - G.W / 2);
    const ceilOf = gy => Math.max(12, gy - 72);

    // ---------- 小工具 ----------
    const part = o => S.parts.push(Object.assign({ vx: 0, vy: 0, g: 0, s: 1 }, o));
    const later = (sec, fn) => S.timers.push({ at: S.t + sec, fn });
    const hop = (who, dur, h) => { S.hops[who] = { t0: S.t, dur, h }; };
    const hopY = who => {
      const h = S.hops[who];
      if (!h || S.t - h.t0 > h.dur) return 0;
      return -Math.round(Math.sin((S.t - h.t0) / h.dur * Math.PI) * h.h);
    };
    function sparkles(x, y, n, spread = 14) {
      for (let i = 0; i < n; i++) {
        part({ x: x + G.rand(-spread, spread), y: y + G.rand(-spread, spread), vy: -8, life: G.rand(0.4, 0.9), c: G.pick(['#ffffff', '#ffd23f', '#fff6d0']) });
      }
    }

    // 拿到一件装备：冒出图标 + 音效 + 说明；全部找齐时提示去门口
    function takeGear(id) {
      if (S.gear.has(id)) { D.open('这里已经找过啦'); return; }
      const g = GEAR.find(o => o.id === id), { gy } = dims();
      S.gear.add(id);
      g.apply(GAME);
      S.got = { id, t0: S.t };
      A.play('gear');
      hop('boy', 0.4, 8);
      sparkles(S.boy.x, gy - 14, 16, 10);
      D.open(g.text);
      if (S.gear.size === GEAR.length && !S.allShown) {
        S.allShown = true;
        D.open(TEXT.allFound);
      }
    }

    // ---------- 屋里可以点的东西 ----------
    // r: 点击区域（世界坐标），stand: 他走到哪里，gear: 这里能找到的装备
    let itemCache = null, itemGy = -1;
    function items(gy) {
      if (itemCache && itemGy === gy) return itemCache;
      itemGy = gy;
      itemCache = [
        {
          id: 'door', r: [10, gy - 30, 24, 30], stand: 22, act() {
            if (S.gear.size < GEAR.length) { D.open(TEXT.notReady); A.play('blip'); hop('boy', 0.3, 4); return; }
            A.play('coin');
            S.leaving = true;
            D.open(TEXT.leave);
            D.onDone = () => G.transition(() => G.Journey());
          },
        },
        { id: 'slingshot', gear: true, r: [CAB_X, gy - CAB_H - 9, CAB_W, CAB_H + 9], stand: CAB_STAND, act() { takeGear('slingshot'); } },
        { id: 'dog', r: [DOG_X - 9, gy - 15, 19, 18], stand: DOG_X + 16, act() { S.wag = S.t; A.play('woof'); D.open(TEXT.dog); } },
        { id: 'sofa', r: [102, gy - 18, 24, 18], stand: 118, act() { D.open(TEXT.sofa); A.play('blip'); } },
        { id: 'topiary', r: [TREE_X - 22, gy - 64, 44, 56], stand: TREE_X + 14, act() { D.open(TEXT.topiary); A.play('ding', 5); } },
        { id: 'pan', gear: true, r: [243, gy - 27, 24, 27], stand: 252, act() { takeGear('pan'); } },
        { id: 'marbles', gear: true, r: [372, gy - 15, 37, 15], stand: 386, act() { takeGear('marbles'); } },
        {
          id: 'cape', gear: true, r: [WARD_X, gy - WARD_H - 3, WARD_W, WARD_H + 3], stand: WARD_STAND, act() {
            S.ward.open = true;
            A.play('blip');
            later(0.35, () => takeGear('cape'));
            later(1.6, () => { S.ward.open = false; });
          },
        },
      ];
      return itemCache;
    }
    // ---------- 画场景 ----------
    function drawRoom(r, cam, d) {
      const { H2, gy } = d, x0 = r.x0 - cam, w = r.x1 - r.x0;
      if (x0 > d.W2 || x0 + w < 0) return;
      G.rect(x0, 0, w, gy, r.wall);
      for (let y = 6, row = 0; y < gy - 20; y += 7, row++) {
        for (let x = r.x0 + (row % 2) * 4 + 2; x < r.x1 - 2; x += 8) G.ART.tinyHeart(x - cam, y, r.pat);   // 小爱心暗纹
      }
      if (r.kitchen) {
        // 白瓷砖墙 + 格子地板
        G.rect(x0, gy - 32, w, 32, '#ffffff');
        for (let y = gy - 32; y < gy; y += 4) G.rect(x0, y, w, 1, '#c6e2d2');
        for (let x = r.x0; x < r.x1; x += 5) G.rect(x - cam, gy - 32, 1, 32, '#c6e2d2');
        for (let y = gy, j = 0; y < H2; y += 3, j++) {
          for (let x = r.x0, i = 0; x < r.x1; x += 3, i++) G.rect(x - cam, y, 3, 3, (i + j) % 2 ? '#efe6d4' : '#d9cdb5');
        }
      } else {
        G.rect(x0, gy - 17, w, 14, '#c08a5a');
        for (let x = r.x0 + 2; x < r.x1 - 10; x += 14) {
          G.rect(x - cam, gy - 14, 11, 9, '#b07a4c');
          G.rect(x - cam, gy - 6, 11, 1, '#d09a68');
        }
        G.rect(x0, gy - 18, w, 2, '#d09a68');
        G.rect(x0, gy - 18, w, 1, '#ecc08c');
        G.rect(x0, gy - 3, w, 3, '#8a5a3c');
        G.rect(x0, gy, w, H2 - gy, '#c48a58');
        for (let y = gy + 5, n = 0; y < H2; y += 6, n++) {
          G.rect(x0, y, w, 1, '#b07848');
          for (let x = r.x0 + (n % 2) * 9; x < r.x1; x += 18) G.rect(x - cam, y - 5, 1, 5, '#b07848');
        }
      }
    }

    function drawWindow(wx, wy, ww, wh, moon) {
      G.rect(wx - 1, wy - 1, ww + 2, wh + 2, '#a06a46');
      G.rect(wx, wy, ww, wh, '#2a1042');
      G.rect(wx, wy, ww, 4, '#3e1858');
      if (moon) G.circle(wx + ww - 6, wy + 5, 3, '#fff0e0');
      for (let i = 0; i < 6; i++) G.rect(wx + 1 + (i * 5 + wx) % (ww - 2), wy + Math.floor((G.t * 7 + i * 6) % (wh - 1)), 1, 1, '#ffffff');
      G.rect(wx + (ww >> 1) - 1, wy, 2, wh, '#a06a46');
      G.rect(wx, wy + (wh >> 1), ww, 1, '#a06a46');
      G.rect(wx, wy + wh - 2, ww, 2, '#ffffff');
      for (const cx of [wx - 4, wx + ww]) {
        G.rect(cx, wy - 2, 4, wh + 4, '#ff8fb3');
        G.rect(cx + (cx < wx ? 3 : 0), wy - 2, 1, wh + 4, '#e0607e');
        G.rect(cx, wy + (wh >> 1) + 1, 4, 1, '#ffffff');
      }
      G.rect(wx - 5, wy - 4, ww + 10, 3, '#e0607e');
      G.rect(wx - 5, wy - 2, ww + 10, 1, '#ffd1dc');
    }

    function drawWorld(cam, d) {
      const { W2, gy } = d, X = x => x - cam, flick = Math.floor(G.t * 10);
      ROOMS.forEach(r => drawRoom(r, cam, d));
      // 房间之间的柱子 + 顶上的木梁
      for (const bx of [98, 240, 320]) {
        G.rect(X(bx) - 2, 0, 4, gy, '#b07a4c');
        G.rect(X(bx) - 2, 0, 1, gy, '#d09a68');
      }
      // 天花板：木板 + 横梁 + 收边
      const ceil = ceilOf(gy);
      G.rect(0, 0, W2, ceil, '#8a5a3c');
      for (let y = 2; y < ceil; y += 5) G.rect(0, y, W2, 1, '#7a4e34');
      for (let x = -(cam % 24); x < W2; x += 24) G.rect(x, 0, 2, ceil, '#6e4630');
      G.rect(0, ceil - 2, W2, 2, '#d09a68');
      G.rect(0, ceil, W2, 1, '#a06a46');
      // 吊灯：玄关一盏小灯笼，餐厅一盏绿色吊灯
      for (const [lx, len, shade] of [[58, 10, '#2b2b3a'], [305, 14, '#e0607e']]) {
        G.rect(X(lx), ceil, 1, len, '#3a2a1e');
        G.rect(X(lx) - 3, ceil + len, 7, 3, shade);
        G.rect(X(lx) - 1, ceil + len + 3, 3, 1, (flick % 7) ? '#ffd23f' : '#ffb347');
      }

      // ===== 玄关 =====
      G.circle(X(36), gy - 48, 5, '#a06a46');
      G.circle(X(36), gy - 48, 4, '#ffffff');
      G.rect(X(36), gy - 51, 1, 3, '#1b1433');
      G.rect(X(36), gy - 48, 2, 1, '#1b1433');
      G.rect(X(10), gy - 31, 24, 31, '#f3e6c8');
      G.rect(X(12), gy - 29, 20, 29, '#8a4a2c');
      G.rect(X(14), gy - 18, 7, 14, '#7a3e24');
      G.rect(X(23), gy - 18, 7, 14, '#7a3e24');
      G.rect(X(16), gy - 27, 12, 5, '#1a1f4f');
      G.rect(X(16 + (Math.floor(G.t * 3) % 10)), gy - 26, 1, 1, '#ffffff');
      G.rect(X(29), gy - 14, 2, 2, '#ffd23f');
      G.draw(WREATH(), X(18), gy - 23);
      G.rect(X(12), gy, 20, 2, '#c8506e');
      // 衣帽架：顶上挂一顶粉色毛线帽，钩子上挂着外套
      G.rect(X(48), gy - 41, 2, 41, '#6e4630');
      G.rect(X(44), gy - 2, 10, 2, '#6e4630');
      G.rect(X(46), gy - 45, 6, 3, '#ff8fb3');
      G.rect(X(47), gy - 46, 4, 1, '#ff8fb3');
      G.rect(X(45), gy - 42, 8, 1, '#e0607e');
      G.rect(X(48), gy - 48, 2, 2, '#ffffff');
      G.draw(COAT(), X(37), gy - 41);
      G.rect(X(56), gy - 2, 4, 2, '#5a3d2b');
      G.rect(X(61), gy - 2, 4, 2, '#5a3d2b');

      // 柜子 + 瓶瓶罐罐（和衣柜同一套木色）
      const qx = X(CAB_X), qy = gy - CAB_H;
      G.rect(qx, qy, CAB_W, CAB_H, '#5a3d2b');
      G.rect(qx + 1, qy, CAB_W - 2, CAB_H - 2, '#a06a46');
      G.rect(qx - 1, qy - 1, CAB_W + 2, 3, '#5a3d2b');
      G.rect(qx - 1, qy - 1, CAB_W + 2, 2, '#c08a5a');
      G.rect(qx + 2, qy + 3, CAB_W - 4, 4, '#8a5a3c');
      G.rect(qx + 3, qy + 4, CAB_W - 6, 2, '#b07a4c');
      G.rect(qx + 12, qy + 4, 1, 2, '#ffd23f');
      for (const dx of [2, 13]) {
        G.rect(qx + dx, qy + 8, 10, 6, '#8a5a3c');
        G.rect(qx + dx + 1, qy + 9, 8, 4, '#b07a4c');
      }
      if (S.gear.has('slingshot')) {
        // 弹弓藏在柜子左边的门里，拿走后门开着、里面空了
        G.rect(qx + 2, qy + 8, 10, 6, '#2a1a14');
        G.rect(qx + 3, qy + 12, 8, 1, '#5a3d2b');
        G.rect(qx - 3, qy + 7, 4, 8, '#5a3d2b');
        G.rect(qx - 2, qy + 8, 2, 6, '#b07a4c');
      } else G.rect(qx + 10, qy + 10, 1, 2, '#ffd23f');
      G.rect(qx + 14, qy + 10, 1, 2, '#ffd23f');
      BOTTLES.forEach(([dx, w, h, c, cap], i) => {
        G.rect(qx + dx, qy - 1 - h, w, h, c);
        G.rect(qx + dx, qy - 1 - h, 1, h, '#ffffff66');
        G.rect(qx + dx + (w > 2 ? 1 : 0), qy - 2 - h, w > 2 ? w - 2 : 1, 1, cap);
      });

      // ===== 客厅 =====
      drawWindow(X(108), gy - 52, 18, 18, false);
      // 墙顶垂下来的爱心挂旗，偶尔一闪
      for (let x = 102; x < 236; x++) {
        const y = ceil + 2 + Math.round(Math.sin((x - 102) / 26.8 * Math.PI) ** 2 * 4);
        G.rect(X(x), y, 1, 1, '#8a5a3c');
        if (x % 6 === 3) ART.tinyHeart(X(x) - 1, y + 1, (x + Math.floor(G.t * 2)) % 7 === 0 ? '#fff6d0' : ['#ff4d6d', '#ffffff', '#ff8fb3'][(x / 6 | 0) % 3]);
      }
      // 沙发：深色描边、靠背、两块坐垫、扶手、抱枕；右扶手上搭着一条格子毯
      const SO = '#4a1420';
      const sofa = [
        [105, gy - 19, 30, 10, '#c22f40'],
        [102, gy - 14, 6, 11, '#a8283a'],
        [132, gy - 14, 6, 11, '#a8283a'],
        [107, gy - 10, 26, 5, '#d23a4c'],
        [107, gy - 5, 26, 3, '#8e2232'],
      ];
      sofa.forEach(([x, y, w, h]) => G.rect(X(x) - 1, y - 1, w + 2, h + 2, SO));
      sofa.forEach(([x, y, w, h, c]) => G.rect(X(x), y, w, h, c));
      G.rect(X(106), gy - 18, 28, 1, '#e05566');
      G.rect(X(120), gy - 18, 1, 8, '#a8283a');
      G.rect(X(120), gy - 10, 1, 5, '#a8283a');
      G.rect(X(108), gy - 10, 24, 1, '#e86070');
      G.rect(X(103), gy - 14, 4, 1, '#c84050');
      G.rect(X(133), gy - 14, 4, 1, '#c84050');
      G.rect(X(104), gy - 2, 2, 2, '#5a3d2b');
      G.rect(X(134), gy - 2, 2, 2, '#5a3d2b');
      G.rect(X(109), gy - 16, 7, 6, SO);
      G.rect(X(110), gy - 15, 5, 4, '#f3e6c8');
      G.rect(X(119), gy - 16, 7, 6, SO);
      G.rect(X(120), gy - 15, 5, 4, '#ff8fb3');
      G.rect(X(121), gy - 14, 1, 1, '#ffffff');
      G.rect(X(123), gy - 14, 1, 1, '#ffffff');
      G.rect(X(122), gy - 13, 1, 1, '#ffffff');
      G.rect(X(129), gy - 16, 9, 14, SO);
      G.rect(X(130), gy - 15, 7, 12, '#f3e6c8');
      for (let i = 0; i < 7; i += 3) G.rect(X(130 + i), gy - 15, 1, 12, '#ff8fb3');
      for (let j = 1; j < 12; j += 3) G.rect(X(130), gy - 15 + j, 7, 1, '#e0607e');
      G.rect(X(130), gy - 15, 7, 1, '#ffffff');
      for (let x = 130; x < 137; x += 2) G.rect(X(x), gy - 2, 1, 1, '#c22f40');
      // 圆地毯
      for (let dy = -3; dy <= 3; dy++) {
        const hw = Math.round(30 * Math.sqrt(1 - (dy / 3.6) ** 2)), y = gy + 4 + dy;
        G.rect(X(TREE_X + 4) - hw, y, hw * 2, 1, '#b8405e');
        if (Math.abs(dy) < 3) {
          G.rect(X(TREE_X + 4) - hw + 3, y, hw * 2 - 6, 1, '#e0607e');
        }
      }
      // 粉色樱花盆栽 + 飘落的花瓣（树下的礼物画在人物前面，见 drawGifts）
      const th = Math.min(58, gy - ceil - 6), bt = blossomTree(th);
      G.draw(bt, X(TREE_X) - (bt.width >> 1), gy + 1 - th);
      for (let i = 0; i < 6; i++) {
        const p = (G.t * 0.18 + i / 6) % 1, px = X(TREE_X) - 20 + ((i * 13) % 40) + Math.round(Math.sin((p * 6 + i) * 2) * 3);
        const py = gy - th + 14 + Math.round(p * (th - 14));
        if (py < gy) G.rect(px, py, (i % 2) + 1, 1, i % 3 ? '#ffadc6' : '#ffe0ea');
      }
      // 壁炉
      const fx = X(198);
      G.rect(fx, gy - 20, 28, 20, '#8a80a8');
      for (let y = gy - 16; y < gy; y += 4) G.rect(fx, y, 28, 1, '#6b5f8a');
      G.rect(fx + 6, gy - 13, 16, 13, '#1b1433');
      for (let i = 0; i < 6; i++) {
        const heat = 0, h = Math.min(12, 3 + ((flick + i * 3) % 4));
        const hx = fx + 7 + Math.round(i * 2.4);
        if (heat) G.rect(hx - 1, gy - h - 1, 3, h, '#ff5a36');
        G.rect(hx, gy - h + heat - 1, 2, h - heat, i % 2 ? '#ff9f1c' : '#ffd23f');
      }
      G.rect(fx + 7, gy - 2, 14, 2, '#5a3d2b');
      G.rect(fx - 2, gy - 23, 32, 3, '#a06a46');
      G.rect(fx - 2, gy - 24, 32, 2, '#e0607e');
      for (let x = 0; x < 32; x += 4) G.rect(fx - 1 + x, gy - 23, 1, 1, '#ffffff');
      for (const cx of [fx + 1, fx + 26]) {
        G.rect(cx, gy - 29, 2, 5, '#fff6d0');
        G.rect(cx, gy - 30, 1, 1, (flick + cx) % 3 ? '#ffd23f' : '#ff9f1c');
      }
      // 壁炉台下沿夹着的两封小情书（信封 + 爱心封口）
      for (const [sx, tilt] of [[fx + 4, 0], [fx + 17, 1]]) {
        G.rect(sx - 1, gy - 21 + tilt, 9, 7, '#8e2242');
        G.rect(sx, gy - 20 + tilt, 7, 5, '#fff0f4');
        G.rect(sx, gy - 20 + tilt, 1, 1, '#ffd1dc'); G.rect(sx + 6, gy - 20 + tilt, 1, 1, '#ffd1dc');
        G.rect(sx + 1, gy - 19 + tilt, 1, 1, '#ffd1dc'); G.rect(sx + 5, gy - 19 + tilt, 1, 1, '#ffd1dc');
        ART.tinyHeart(sx + 2, gy - 19 + tilt, '#ff4d6d');
        G.rect(sx + 3, gy - 22, 1, 2, '#ffd23f');   // 小夹子
      }
      // 壁炉上方的装饰画：星月夜
      const ax = X(201), ay = gy - 52;
      G.rect(ax - 1, ay - 1, 24, 19, '#b08a64');
      G.rect(ax, ay, 22, 17, '#fdf8ee');
      G.rect(ax, ay, 22, 1, '#ffffff');
      G.rect(ax + 2, ay + 2, 18, 13, '#2b4a8c');
      for (const [x, y, w] of [[2, 4, 5], [5, 5, 6], [10, 4, 4], [12, 6, 5], [4, 8, 7], [9, 9, 6]]) G.rect(ax + x, ay + y, w, 1, '#5b8fd0');
      G.rect(ax + 16, ay + 3, 3, 3, '#ffd23f');
      G.rect(ax + 16, ay + 3, 1, 1, '#fff6d0');
      for (const [x, y] of [[8, 3], [12, 3], [10, 7], [17, 8]]) G.rect(ax + x, ay + y, 1, 1, '#fff3b0');
      G.rect(ax + 2, ay + 11, 18, 4, '#1f3566');
      G.rect(ax + 12, ay + 10, 8, 2, '#1f3566');
      for (const x of [9, 12, 15]) G.rect(ax + x, ay + 13, 1, 1, '#ffd23f');
      G.rect(ax + 4, ay + 6, 2, 9, '#14301f');
      G.rect(ax + 4, ay + 4, 1, 2, '#14301f');
      // 沙发旁坐着的小柴犬（点它会叫两声）
      const jump = S.t - S.wag < 0.6 && Math.floor(S.t * 8) % 2 ? 2 : 0;
      G.draw(DOG(), X(DOG_X - 9), gy - 15 - jump);

      // ===== 餐厅（240~320） =====
      G.rect(X(244), gy - 58, 44, 14, '#f3e6c8');
      for (const x of [244, 255, 266, 277]) G.rect(X(x), gy - 58, 1, 14, '#c8b48a');
      for (const x of [253, 264, 275, 286]) G.rect(X(x), gy - 52, 1, 2, '#a06a46');
      G.rect(X(244), gy - 45, 44, 1, '#c8b48a');
      G.rect(X(296), gy - 40, 20, 2, '#a06a46');
      for (const [x, c] of [[298, '#e23b4b'], [302, '#ffd23f'], [306, '#2f8a55'], [310, '#5bc0eb']]) G.rect(X(x), gy - 44, 3, 4, c);
      // 料理台 + 烤箱 + 挂在墙上的平底锅（拿走后只剩钩子）
      G.rect(X(244), gy - 14, 22, 14, '#c08a5a');
      G.rect(X(243), gy - 15, 24, 2, '#e8e0d0');
      G.rect(X(247), gy - 12, 14, 10, '#4a4a5a');
      G.rect(X(249), gy - 10, 10, 5, '#ff9f1c');
      for (const x of [250, 253, 256]) G.rect(X(x), gy - 8, 2, 2, '#8a4a2c');
      G.rect(X(249), gy - 12, 10, 1, '#d0d0d8');
      G.rect(X(257), gy - 26, 1, 2, '#5a5a6a');
      if (!S.gear.has('pan')) {
        G.circle(X(257), gy - 20, 4, '#1b1433');
        G.circle(X(257), gy - 20, 3, '#4a4a5a');
        G.rect(X(256), gy - 22, 1, 1, '#8a8a9a');
        G.rect(X(257), gy - 25, 1, 2, '#8a5a3c');
      }
      // 冰箱
      G.rect(X(272), gy - 35, 14, 35, '#1b1433');
      G.rect(X(273), gy - 34, 12, 34, '#e8eef4');
      G.rect(X(273), gy - 22, 12, 1, '#b8c4d0');
      G.rect(X(283), gy - 31, 1, 6, '#b8c4d0');
      G.rect(X(283), gy - 19, 1, 8, '#b8c4d0');
      G.rect(X(275), gy - 31, 6, 5, '#ffffff');
      G.rect(X(275), gy - 31, 6, 1, '#e23b4b');
      G.rect(X(277), gy - 29, 2, 2, '#ff7aa2');
      for (const [x, y, c] of [[276, gy - 18, '#5bc0eb'], [279, gy - 15, '#ffd23f'], [276, gy - 12, '#7bd389']]) G.rect(X(x), y, 2, 2, c);
      // 餐桌 + 两把椅子 + 两杯绿色果汁（插着吸管）
      for (const [sx, back] of [[290, 290], [314, 318]]) {
        G.rect(X(back), gy - 18, 1, 11, '#a06a46');
        G.rect(X(sx), gy - 9, 5, 2, '#c08a5a');
        G.rect(X(sx), gy - 7, 1, 7, '#8a5a3c');
        G.rect(X(sx + 4), gy - 7, 1, 7, '#8a5a3c');
      }
      G.rect(X(296), gy - 12, 18, 2, '#a06a46');
      G.rect(X(296), gy - 12, 18, 1, '#c08a5a');
      G.rect(X(297), gy - 10, 1, 10, '#8a5a3c');
      G.rect(X(312), gy - 10, 1, 10, '#8a5a3c');
      G.rect(X(304), gy - 15, 3, 3, '#ffffff');      // 小花瓶 + 一枝玫瑰
      G.rect(X(305), gy - 19, 1, 4, '#2f8a55');
      ART.drawRose(X(304), gy - 21, '#e23b4b');
      for (const x of [299, 307]) {
        G.rect(X(x), gy - 18, 5, 6, '#2e7d3a');       // 杯子描边
        G.rect(X(x + 1), gy - 18, 3, 5, '#6fcf3f');   // 绿色果汁
        G.rect(X(x + 1), gy - 18, 3, 1, '#c8f59a');   // 液面
        G.rect(X(x + 1), gy - 16, 1, 2, '#b4ec7d');   // 高光
        G.rect(X(x + 3), gy - 20, 1, 2, '#e23b4b');   // 吸管
        G.rect(X(x + 4), gy - 21, 1, 1, '#e23b4b');
      }

      // ===== 卧室（320~464） =====
      drawWindow(X(326), gy - 53, 20, 20, true);
      G.rect(X(322), ceil + 4, 138, 1, '#c8a0a0');
      FAIRY.forEach((x, i) => ART.tinyHeart(X(x) - 1, ceil + 5 + (i % 2), (i + Math.floor(G.t * 2)) % 3 ? '#ff8fb3' : '#fff0f4'));
      // 矮柜 + 唱片机（放歌时唱片转、冒音符）
      G.rect(X(323), gy - 12, 15, 12, '#a06a46');
      G.rect(X(323), gy - 12, 15, 1, '#c08a5a');
      G.rect(X(325), gy - 7, 11, 1, '#8a5a3c');
      G.rect(X(324), gy - 17, 13, 5, '#3a2a2a');
      G.rect(X(325), gy - 18, 8, 1, '#1b1433');
      G.rect(X(328 + (A.bgmOn ? Math.floor(G.t * 8) % 3 : 0)), gy - 18, 1, 1, '#e23b4b');
      G.rect(X(334), gy - 19, 1, 2, '#d0d0d8');
      // 电视柜 + 电视（屏幕里一直在掉小方块）+ 游戏机 + 手柄
      G.rect(X(344), gy - 9, 22, 9, '#a06a46');
      G.rect(X(344), gy - 9, 22, 1, '#c08a5a');
      G.rect(X(355), gy - 7, 1, 7, '#8a5a3c');
      G.rect(X(350), gy - 10, 10, 1, '#3a2a2a');
      G.rect(X(345), gy - 27, 20, 17, '#1b1433');
      G.rect(X(346), gy - 26, 18, 14, '#141432');
      const tvc = ['#e23b4b', '#ffd23f', '#2f9e5e', '#5bc0eb', '#b388ff'];
      for (let i = 0; i < 9; i++) G.rect(X(346 + i * 2), gy - 14, 2, 2, tvc[i % 5]);
      for (let i = 0; i < 5; i++) G.rect(X(348 + i * 2), gy - 16, 2, 2, tvc[(i + 2) % 5]);
      const fy = Math.floor(G.t * 4) % 6, fc = tvc[Math.floor(G.t * 4 / 6) % 5];
      G.rect(X(354), gy - 26 + fy * 2, 4, 2, fc);
      G.rect(X(356), gy - 24 + fy * 2, 2, 2, fc);
      G.rect(X(346), gy - 26, 18, 1, '#2a2a5a');
      G.rect(X(347), gy - 6, 6, 3, '#e8e8f0');
      G.rect(X(348), gy - 5, 1, 1, '#e23b4b');
      G.rect(X(351), gy - 5, 1, 1, '#5bc0eb');
      G.rect(X(358), gy - 4, 5, 2, '#5a5a6a');
      G.rect(X(353), gy - 5, 5, 1, '#3a3a4a');
      // 床（两个枕头）；床底下露出一点弹珠袋
      G.rect(X(405), gy - 20, 4, 20, '#a06a46');
      G.rect(X(372), gy - 20, 3, 20, '#a06a46');
      G.rect(X(374), gy - 11, 32, 6, '#f3e6c8');
      G.rect(X(374), gy - 13, 22, 8, '#e88aa0');
      for (let x = 375; x < 396; x += 4) G.rect(X(x), gy - 12, 2, 1, '#ffffff');
      G.rect(X(395), gy - 14, 9, 3, '#ffffff');
      G.rect(X(396), gy - 16, 8, 2, '#f3e6c8');
      G.rect(X(374), gy - 5, 32, 2, '#a06a46');
      if (!S.gear.has('marbles')) {
        G.rect(X(384), gy - 3, 5, 3, '#2a5a8a');
        G.rect(X(385), gy - 2, 1, 1, '#ffffff');
        G.rect(X(387), gy - 2, 1, 1, '#ffd23f');
      }
      // 床头柜 + 台灯
      G.rect(X(410), gy - 10, 12, 10, '#a06a46');
      G.rect(X(410), gy - 10, 12, 1, '#c08a5a');
      G.rect(X(415), gy - 18, 2, 8, '#6e4630');
      G.rect(X(411), gy - 26, 10, 8, '#ffd27a');
      G.rect(X(411), gy - 26, 10, 1, '#fff6d0');
    }

    function drawWardrobe(cam, gy) {
      const x = WARD_X - cam, y = gy - WARD_H, p = S.ward.door, half = WARD_W / 2 - 2;
      G.rect(x - 1, y - 3, WARD_W + 2, 4, '#5a3d2b');
      G.rect(x, y - 2, WARD_W, 2, '#c08a5a');
      G.rect(x, y, WARD_W, WARD_H, '#5a3d2b');
      G.rect(x + 1, y + 1, WARD_W - 2, WARD_H - 3, '#8a5a3c');
      // 柜子里：暗色背板、挂衣杆、几件衣服和红色披风（拿走后就没了）
      G.rect(x + 2, y + 2, WARD_W - 4, WARD_H - 6, '#2e1c14');
      if (p > 0) {
        G.rect(x + 2, y + 5, WARD_W - 4, 1, '#d0d0d8');
        [['#4a78c8', '#345a9e'], ['#ff8fb3', '#ffe0ea'], ['#e23b4b', '#ffd23f'], ['#b388ff', '#ffffff']].forEach(([c, d], i) => {
          if (i === 2 && S.gear.has('cape')) return;
          const hx = x + 3 + i * 6;
          G.rect(hx + 1, y + 6, 2, 1, '#9aa5b8');
          G.rect(hx, y + 7, i === 2 ? 5 : 4, i === 2 ? 22 : 14 + (i % 2) * 3, c);
          G.rect(hx, y + 7, i === 2 ? 5 : 1, 1, d);
        });
      }
      // 两扇门：关着时盖住柜子，打开时翻到两边
      const inW = Math.round(half * (1 - p)), outW = Math.round(7 * p), dh = WARD_H - 6;
      for (const side of [0, 1]) {
        if (inW > 0) {
          const dx = side ? x + WARD_W - 2 - inW : x + 2;
          G.rect(dx, y + 2, inW, dh, '#a06a46');
          G.rect(dx, y + 2, inW, 1, '#c08a5a');
          if (inW > 6) {
            G.rect(dx + 2, y + 5, inW - 4, 13, '#8a5a3c');
            G.rect(dx + 3, y + 6, inW - 5, 12, '#b07a4c');
            G.rect(dx + 2, y + 21, inW - 4, 15, '#8a5a3c');
            G.rect(dx + 3, y + 22, inW - 5, 14, '#b07a4c');
          }
          G.rect(side ? dx : dx + inW - 1, y + 2, 1, dh, '#6e4630');
          if (inW > 3) G.rect(side ? dx + 1 : dx + inW - 2, y + 18, 1, 4, '#ffd23f');
        }
        if (outW > 0) {
          const dx = side ? x + WARD_W : x - outW;
          G.rect(dx, y + 1, outW, WARD_H - 2, '#5a3d2b');
          if (outW > 2) G.rect(dx + 1, y + 2, outW - 2, WARD_H - 4, '#b07a4c');
        }
      }
    }
    // 花架下的礼物：爱心巧克力盒、小熊、扎蝴蝶结的礼盒；放在地毯前面、画在人物之上，他走过去时不会把礼物挡住
    // [离花架中心的距离, 宽]（点礼物时按这个位置冒星光）
    const GIFTS = [[-16, 11], [-4, 9], [6, 9]];
    function drawGifts(cam, gy) {
      const c = G.ctx, R = G.rect, cx = TREE_X - cam, base = gy + 5;
      c.save();
      c.scale(2, 2);   // 和场景一样按半分辨率的像素来画
      // 爱心巧克力盒：深色描边、红色盒身、金色丝带
      const hx = cx - 16, hy = base - 9;
      for (let j = 0; j < 9; j++) {
        for (let i = 0; i < 11; i++) {
          const at = (a, b) => G.ART.inHeart((a + 0.5 - 5.5) / 5.5 * 1.16, 1.24 - (b + 0.5) / 9 * 2.3);
          if (!at(i, j)) continue;
          const edge = !at(i - 1, j) || !at(i + 1, j) || !at(i, j - 1) || !at(i, j + 1);
          R(hx + i, hy + j, 1, 1, edge ? '#4a0a1e' : j < 3 ? '#ff4d6d' : '#e23b4b');
        }
      }
      R(hx + 2, hy + 2, 1, 1, '#ffd1dc');
      R(hx + 5, hy + 1, 1, 6, '#ffd23f');
      R(hx + 1, hy + 3, 9, 1, '#ffd23f');
      R(hx + 4, hy - 1, 3, 2, '#ffd23f');
      // 小熊：坐着，抱着一颗小爱心
      const bx = cx - 4, by = base - 10;
      R(bx - 1, by - 1, 11, 11, '#3a2014');
      R(bx, by + 4, 9, 6, '#c08a5a');
      R(bx + 1, by, 7, 5, '#c08a5a');
      R(bx, by - 1, 3, 2, '#c08a5a'); R(bx + 6, by - 1, 3, 2, '#c08a5a');
      R(bx + 1, by, 1, 1, '#e0a8b0'); R(bx + 7, by, 1, 1, '#e0a8b0');
      R(bx + 3, by + 2, 1, 1, '#1b1433'); R(bx + 5, by + 2, 1, 1, '#1b1433');
      R(bx + 3, by + 3, 3, 1, '#e8c09a'); R(bx + 4, by + 3, 1, 1, '#5a3020');
      G.ART.tinyHeart(bx + 3, by + 5, '#ff4d6d');
      R(bx + 1, by + 9, 2, 1, '#e8c09a'); R(bx + 6, by + 9, 2, 1, '#e8c09a');
      // 白色礼盒 + 粉色丝带
      const gx = cx + 6, gw = 9, gh = 7, gyy = base - gh;
      R(gx - 1, gyy - 1, gw + 2, gh + 1, '#1b1433');
      R(gx, gyy, gw, gh, '#fff6f8');
      R(gx, gyy + gh - 2, gw, 2, '#f0d0da');
      R(gx + (gw >> 1), gyy, 1, gh, '#ff4d6d');
      R(gx, gyy + (gh >> 1), gw, 1, '#ff4d6d');
      R(gx + (gw >> 1) - 2, gyy - 2, 2, 2, '#ff4d6d');
      R(gx + (gw >> 1) + 1, gyy - 2, 2, 2, '#ff4d6d');
      c.restore();
    }


    // ---------- 角色、按钮、装备栏（原分辨率） ----------
    function drawGearBar() {
      const ic = ICONS();
      G.rect(0, 17, 6 + GEAR.length * 19, 18, 'rgba(27,20,51,0.75)');
      GEAR.forEach((g, i) => {
        const x = 4 + i * 19, y = 19;
        G.rect(x, y, 17, 14, '#2e2366');
        if (S.gear.has(g.id)) { const s = ic[g.id]; G.draw(s, x + Math.round((17 - s.width) / 2), y + Math.round((14 - s.height) / 2)); }
        else G.text('?', x + 6, y + 4, { color: '#6a5aa0' });
      });
    }

    later(0.6, () => D.open(TEXT.welcome));

    const scene = {
      update(dt) {
        S.t += dt;
        const { gy } = dims(), b = S.boy;
        S.timers = S.timers.filter(tm => (tm.at <= S.t ? (tm.fn(), false) : true));
        D.update(dt);

        // ---- 他的移动：按住箭头 > 自动走向目标 ----
        const holds = Object.values(S.hold);
        const dir = holds.includes('L') ? -1 : holds.includes('R') ? 1 : 0;
        const x0 = b.x;
        if (S.leaving || D.cur) { /* 看对话 / 正在出门 */ }
        else if (dir) {
          b.target = null; b.pending = null;
          b.x += dir * SPEED * dt;
          b.flip = dir < 0;
        } else if (b.target !== null) {
          const dx = b.target - b.x;
          if (Math.abs(dx) <= 1) {
            b.x = b.target;
            const it = b.pending;
            b.target = null; b.pending = null;
            if (it) { S.seen.add(it.id); it.act(); }
          } else {
            b.x += Math.sign(dx) * Math.min(Math.abs(dx), SPEED * dt);
            b.flip = dx < 0;
          }
        }
        b.x = G.clamp(b.x, 8, WORLD - 8);
        b.walking = Math.abs(b.x - x0) > 0.01;
        if (b.walking && (b.stepT -= dt) <= 0) { b.stepT = 0.3; A.play('step'); }

        S.ward.door = G.clamp(S.ward.door + (S.ward.open ? dt : -dt) * 4, 0, 1);
        for (const p of S.parts) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
        S.parts = S.parts.filter(p => p.life > 0);
        for (const f of S.floats) { f.y -= 12 * dt; f.life -= dt; }
        S.floats = S.floats.filter(f => f.life > 0);
      },

      draw(ctx) {
        const d = dims(), { gy } = d, cam = camOf(), b = S.boy;
        if (!wb || wb.width !== d.W2 || wb.height !== d.H2) wb = G.makeCanvas(d.W2, d.H2);
        const main = G.ctx;
        G.ctx = wb.getContext('2d');
        G.ctx.imageSmoothingEnabled = false;
        drawWorld(cam, d);
        drawWardrobe(cam, gy);
        for (const p of S.parts) {
          if (p.life < 0.2 && Math.floor(G.t * 20) % 2) continue;
          if (p.spr) G.draw(p.spr, p.x - cam - 2, p.y - 2);
          else G.rect(p.x - cam, p.y, p.s, p.s, p.c);
        }
        G.ctx = main;
        ctx.drawImage(wb, 0, 0, d.W2 * 2, d.H2 * 2);

        const feet = (gy + FEET) * 2, bx = Math.round(b.x);
        ART.drawHero(P.boy, (bx - cam) * 2, feet, { flip: b.flip, dy: hopY('boy'), walk: b.walking });
        drawGifts(cam, gy);

        // 刚拿到的装备：从头顶升起来，放大 2 倍
        if (S.got && S.t - S.got.t0 < 1.6) {
          const k = Math.min(1, (S.t - S.got.t0) / 0.4), s = ICONS()[S.got.id];
          G.draw(s, (bx - cam) * 2 - s.width, feet - 48 - Math.round(k * 12) - s.height * 2, 2);
        }

        // 还没看过的东西头上有提示：装备是闪闪的金色星光，其他是小爱心
        const blink = Math.floor(G.t * 2.5) % 2;
        items(gy).forEach(it => {
          if (S.seen.has(it.id) || (it.gear && S.gear.has(it.id))) return;
          const sx = (it.r[0] + it.r[2] / 2 - cam) * 2, sy = it.r[1] * 2 - 10 + (blink ? -2 : 0);
          if (sx < -4 || sx > G.W + 4) return;
          if (it.gear) {
            G.rect(sx - 4, sy + 3, 9, 1, '#ffd23f');
            G.rect(sx, sy - 1, 1, 9, '#ffd23f');
            G.rect(sx - 1, sy + 2, 3, 3, '#fff6d0');
          } else if (it.id !== 'door' || S.gear.size === GEAR.length) G.draw(HINT(), sx - 3, sy);
        });

        UI.topBar('我们的家', '装备 ' + S.gear.size + '/' + GEAR.length);
        drawGearBar();
        const br = UI.btnRects(), holds = Object.values(S.hold);
        UI.arrowBtn(br.L[0], br.L[1], -1, holds.includes('L'));
        UI.arrowBtn(br.R[0], br.R[1], 1, holds.includes('R'));
        D.draw();
      },

      down(x, y, id) {
        if (D.tap()) return;
        if (UI.tapTopBar(x, y) || S.leaving) return;
        const k = UI.hitArrow(x, y);
        if (k) { S.hold[id] = k; return; }
        // 点屋里：先看是不是点到了东西，否则就走过去
        const { gy } = dims(), cam = camOf(), wx = x / 2 + cam, wy = y / 2;
        const it = items(gy).find(o => wx >= o.r[0] && wx < o.r[0] + o.r[2] && wy >= o.r[1] && wy < o.r[1] + o.r[3]);
        if (it) { S.boy.target = it.stand; S.boy.pending = it; A.play('blip'); }
        else if (wy > gy - 20) { S.boy.target = G.clamp(wx, 8, WORLD - 8); S.boy.pending = null; }
      },

      up(x, y, id) { delete S.hold[id]; },

      _state: S,   // 调试用
    };
    return scene;
  };
})();
