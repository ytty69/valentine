// 调试用：网址后加 ?won 从刚打败恶龙开始（正常结局）；?angel 直接看隐藏结局（顶楼已连续死两次）；?walk 直接看他捧花走回家；?explore 直接从通关后找宝箱开始；?drive 直接看开车回家的结局；?skip 直接进「我们的家」；?road 带齐装备直接上路；?battle 满装备 + 特殊道具直接闯城堡（?battle=3 直接到顶楼打恶龙）
const Q = location.search;
if (/[?&](road|battle|explore|angel|won)/.test(Q)) {
  const g = G.GAME;
  ['slingshot', 'marbles', 'pan', 'cape'].forEach(id => g.gear.add(id));
  Object.assign(g, { weapon: /battle|explore|angel|won/.test(Q) ? 3 : 1, atk: 20, hpBonus: /battle|explore|angel|won/.test(Q) ? 30 : 20, special: /battle|angel/.test(Q) });
  if (/angel/.test(Q)) g.bossDeaths = 2;
}
if (/[?&]drive/.test(Q)) Object.assign(G.GAME, { shades: true, flowers: true });
const make = () => (/[?&]won/.test(Q) ? G.Battle(3, null, { won: true }) : /[?&]angel/.test(Q) ? G.Battle(3) : /[?&]walk/.test(Q) ? G.Journey({ walk: true }) : /[?&]explore/.test(Q) ? G.Battle(3, null, { explore: true }) : /[?&]drive/.test(Q) ? G.Journey({ drive: true }) : /[?&]battle/.test(Q) ? G.Battle(+((Q.match(/battle=(\d)/) || [])[1] || 0)) : /[?&]road/.test(Q) ? G.Journey() : /[?&]skip/.test(Q) ? G.Home() : G.Intro());
// 测试链接：先「点击开始」——浏览器要点一下屏幕才能出声，点了再进场景，开场的音乐和音效就不会漏掉
const DEBUG = /[?&](won|angel|walk|explore|drive|battle|road|skip)/.test(Q);
G.start(DEBUG ? {
  update() {},
  draw(ctx) {
    ctx.fillStyle = '#1b1433'; ctx.fillRect(0, 0, G.W, G.H);
    if (Math.floor(G.t * 2) % 2) G.text('点击开始', G.W / 2, Math.round(G.H / 2) - 6, { color: '#ffffff', align: 'center' });
  },
  down() { if (!this.go) { this.go = true; G.audio.play('blip'); G.setScene(make()); } },
  up() {},
} : make());
