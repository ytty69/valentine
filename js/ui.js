/* 公共界面：对话框、说话气泡、左右箭头按钮、顶栏（原分辨率） */
(function () {
  const BTN = 40;

  // 文字自动换行（\n 强制换行）
  function wrap(s, maxW) {
    const lines = [];
    for (const para of s.split('\n')) {
      let cur = '';
      for (const ch of para) {
        if (cur && G.textWidth(cur + ch) > maxW) { lines.push(cur); cur = ch; } else cur += ch;
      }
      lines.push(cur);
    }
    return lines;
  }

  // 屏幕上方的对话框：一句句排队显示；name 为说话人（显示在框的左上角）
  // tap() 返回 true 表示这次点击被对话框用掉了（先把字显示完整，再点一下关掉）
  function dialogBox() {
    const D = {
      cur: null, queue: [], onDone: null,
      open(text, name, color) {
        if (D.cur) { D.queue.push([text, name, color]); return; }
        D.cur = { lines: wrap(text, Math.min(G.W, 260) - 24), age: 0, name, color };
      },
      update(dt) { if (D.cur) D.cur.age += dt; },
      done() { return D.cur && Math.floor(D.cur.age * 24) >= D.cur.lines.join('').length; },
      tap() {
        if (!D.cur) return false;
        if (!D.done()) { D.cur.age = 99; return true; }
        D.cur = null;
        if (D.queue.length) D.open(...D.queue.shift());
        else if (D.onDone) { const f = D.onDone; D.onDone = null; f(); }
        return true;
      },
      draw() {
        const dg = D.cur;
        if (!dg) return;
        const w = Math.min(G.W, 260) - 8, h = dg.lines.length * 14 + 14, x = Math.round((G.W - w) / 2), y = dg.name ? 30 : 22;
        if (dg.name) {
          const nw = G.textWidth(dg.name) + 12;
          G.box(x + 4, y - 13, nw, 15, dg.color || '#ff4d6d', '#ffffff');
          G.text(dg.name, x + 10, y - 9, { color: '#ffffff' });
        }
        G.box(x, y, w, h, '#1b1433', '#ffffff');
        let n = Math.floor(dg.age * 24);
        dg.lines.forEach((ln, i) => {
          const shown = Array.from(ln).slice(0, Math.max(0, n)).join('');
          n -= Array.from(ln).length;
          G.text(shown, x + 8, y + 10 + i * 14, { color: '#ffffff' });
        });
        if (n >= 0 && Math.floor(G.t * 3) % 2) {
          const tx = x + w - 12, ty = y + h - 8;
          G.rect(tx, ty, 5, 1, '#ffd23f');
          G.rect(tx + 1, ty + 1, 3, 1, '#ffd23f');
          G.rect(tx + 2, ty + 2, 1, 1, '#ffd23f');
        }
      },
    };
    return D;
  }

  // 头顶的说话气泡；think 为思考气泡（云朵形状）
  function bubble(text, sx, headY, think, maxW = 104) {
    const lines = wrap(text, maxW);
    const w = Math.max(...lines.map(l => G.textWidth(l))) + 10, h = lines.length * 14 + 6;
    const px = Math.round(sx), bx = G.clamp(px - Math.round(w / 2), 2, G.W - w - 2), by = Math.round(headY) - h - (think ? 12 : 6);
    if (think) {
      for (const [grow, col] of [[1, '#1b1433'], [0, '#ffffff']]) {
        for (let x = bx + 2; x <= bx + w - 2; x += 8) { G.circle(x, by + 3, 4 + grow, col); G.circle(x, by + h - 3, 4 + grow, col); }
        G.circle(bx + w - 2, by + 3, 4 + grow, col); G.circle(bx + w - 2, by + h - 3, 4 + grow, col);
        G.circle(bx, by + (h >> 1), 4 + grow, col); G.circle(bx + w, by + (h >> 1), 4 + grow, col);
      }
      G.rect(bx, by + 2, w, h - 4, '#ffffff');
      G.box(px + 4, by + h + 4, 6, 5, '#ffffff', '#1b1433');
      G.box(px + 1, by + h + 9, 4, 4, '#ffffff', '#1b1433');
    } else {
      G.box(bx, by, w, h, '#ffffff', '#1b1433');
      G.rect(px - 1, by + h - 1, 2, 1, '#ffffff');
      G.rect(px - 2, by + h, 1, 1, '#1b1433');
      G.rect(px - 1, by + h, 2, 1, '#ffffff');
      G.rect(px + 1, by + h, 1, 1, '#1b1433');
      G.rect(px - 1, by + h + 1, 2, 1, '#1b1433');
    }
    lines.forEach((ln, i) => G.text(ln, bx + 5, by + 6 + i * 14, { color: '#1b1433' }));
  }

  function arrowBtn(x, y, dir, pressed) {
    const off = pressed ? 2 : 0, col = pressed ? '#1b1433' : '#ffffff';
    G.box(x, y + 3, BTN, BTN, '#120d24', '#0b0b1a');
    G.box(x, y + off, BTN, BTN, pressed ? '#ffd23f' : '#2e2366', '#0b0b1a');
    G.rect(x + 2, y + off + 1, BTN - 4, 1, pressed ? '#ffffff' : '#4b3a8c');
    const cx = x + BTN / 2, cy = y + off + BTN / 2;
    for (let i = 0; i < 8; i++) {
      const h = 2 + i * 2, xx = dir < 0 ? cx - 7 + i : cx + 6 - i;
      G.rect(xx, cy - h / 2, 1, h, col);
    }
    G.rect(dir < 0 ? cx + 1 : cx - 8, cy - 3, 7, 6, col);
  }
  const btnRects = () => ({ L: [8, G.H - BTN - 11], R: [G.W - BTN - 8, G.H - BTN - 11] });
  // 点到了哪个箭头（'L' / 'R' / null）
  function hitArrow(x, y) {
    const br = btnRects();
    for (const k of ['L', 'R']) {
      const [bx, by] = br[k];
      if (x >= bx - 4 && x < bx + BTN + 4 && y >= by - 4 && y < by + BTN + 6) return k;
    }
    return null;
  }

  // 顶栏：左边标题，右边一段文字 + 静音按钮；点到静音按钮返回 true
  function topBar(title, right, titleColor = '#ffb3c6') {
    G.rect(0, 0, G.W, 17, '#1b1433');
    G.text(title, 6, 6, { color: titleColor });
    if (right) G.text(right, G.W - 26, 6, { color: '#ffffff', align: 'right' });
    G.draw(G.audio.muted ? G.SPR.soundOff : G.SPR.soundOn, G.W - 15, 5);
  }
  function tapTopBar(x, y) {
    if (y >= 17) return false;
    const A = G.audio;
    if (x > G.W - 22) { A.setMuted(!A.muted); if (!A.muted) A.play('blip'); }
    return true;
  }

  // 战斗 / 旅途共用：一排小爱心表示生命（传入生命值，每 10 点一颗心）
  // 生命没有上限：超过出发时的生命也照样多画心；太多（超过 14 颗）时显示成「♥×N」
  function hearts(x, y, hp, maxHp) {
    const n = Math.ceil(hp / 10), max = Math.max(n, Math.ceil(maxHp / 10));
    if (max > 14) { G.draw(G.SPR.heartS, x, y); G.text('×' + n, x + 7, y - 2, { color: '#ff8fb3' }); return; }
    for (let i = 0; i < max; i++) {
      if (i < n) G.draw(G.SPR.heartS, x + i * 7, y);
      else { G.rect(x + i * 7, y + 1, 5, 3, '#3a2a4a'); G.rect(x + i * 7 + 1, y + 4, 3, 1, '#3a2a4a'); }
    }
  }

  G.UI = { BTN, wrap, dialogBox, bubble, arrowBtn, btnRects, hitArrow, topBar, tapTopBar, hearts };
})();
