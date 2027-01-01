// The jigsaw game: level chooser, board, scattered pieces and dragging.
(function () {
  const LEVELS = { easy: { name: 'Easy', cols: 5, rows: 4 }, medium: { name: 'Medium', cols: 6, rows: 6 }, hard: { name: 'Hard', cols: 7, rows: 7 } };
  const $ = id => document.getElementById(id);
  const screen = $('play'), stage = $('stage'), board = $('board'), hint = $('hint');
  const chooser = $('chooser'), preview = $('preview'), done = $('done');
  let scene, game = null, drag = null;

  // ----- Level chooser -----
  let chosen = 'easy', last = performance.now();
  const keyOf = level => `${scene.id}:${level}`;
  function pick(level) {
    chosen = level;
    chooser.querySelectorAll('[data-level]').forEach(b => {
      const k = b.dataset.level, l = LEVELS[k], best = Store.data.best[keyOf(k)];
      b.setAttribute('aria-pressed', k === level);
      b.innerHTML = `<b>${l.name} — ${l.cols * l.rows} Pieces</b><small>${best ? 'Best ' + formatTime(best) : 'Not completed yet'}</small>`;
    });
    $('start').textContent = Store.data.saved[keyOf(level)] ? 'Resume Puzzle' : 'Start Puzzle';
  }
  window.openChooser = function (next) {
    scene = next;
    $('chooser-title').textContent = scene.title;
    $('chooser-img').src = scene.thumb;
    // Open on the level that has an unfinished puzzle, if there is one
    pick(Object.keys(LEVELS).find(k => Store.data.saved[keyOf(k)]) || 'easy');
    chooser.showModal();
  };
  chooser.querySelectorAll('[data-level]').forEach(b => b.onclick = () => pick(b.dataset.level));
  $('start').onclick = () => { chooser.close(); start(chosen); };
  $('chooser-close').onclick = () => chooser.close();

  // ----- Starting a game -----
  // keep: piece shapes and tray order to reuse (restart or resume)
  function start(levelKey, keep) {
    save();
    cancelDrag();
    hidePops();
    location.hash = 'play';
    show(true);
    const level = LEVELS[levelKey];
    const key = keyOf(levelKey);
    // Wide pictures use 8 columns x 6 rows on Medium, so pieces stay near square
    const g = game = { scene, levelKey, key, ...level, total: level.cols * level.rows, left: level.cols * level.rows, pieces: [], ms: 0 };
    const memory = keep || Store.data.saved[key];
    stage.querySelectorAll('.piece').forEach(el => el.remove());
    hint.hidden = true;
    board.width = board.height = 0;
    $('retry').hidden = true;
    $('title').textContent = `${scene.title} · ${level.name}`;
    $('ref-thumb').src = scene.thumb;
    $('status').textContent = 'Loading picture…';
    $('bar').style.width = '0';
    const img = new Image();
    img.onload = () => { if (game === g) build(img, memory); };
    img.onerror = () => {
      if (game !== g) return;
      $('status').textContent = 'Picture failed to load. Check your internet.';
      $('retry').hidden = false;
    };
    img.src = scene.full;
  }
  $('retry').onclick = () => start(game.levelKey);

  function save() {
    if (!game || !game.img || !game.left) return;
    const { across, down, order, ms, pieces } = game;
    Store.data.saved[game.key] = { across, down, order, ms, placed: pieces.map(p => p.placed ? 1 : 0) };
    Store.write();
  }

  // Outline of one piece, in picture pixels
  function outline(r, c) {
    const { cw, ch, across, down, rows, cols } = game;
    const s = Math.min(cw, ch), path = new Path2D();
    const x = c * cw, y = r * ch;
    path.moveTo(x, y);
    function edge(x1, y1, x2, y2, bump) {
      if (bump) {
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
        // along: distance from the middle of the edge, out: height of the knob
        const p = (along, out) => [x1 + dx / 2 + ux * along * s + uy * out * s * bump,
                                   y1 + dy / 2 + uy * along * s - ux * out * s * bump];
        path.lineTo(...p(-.14, 0));
        path.bezierCurveTo(...p(-.04, .02), ...p(-.22, .24), ...p(0, .24));
        path.bezierCurveTo(...p(.22, .24), ...p(.04, .02), ...p(.14, 0));
      }
      path.lineTo(x2, y2);
    }
    edge(x, y, x + cw, y, r ? -across[r][c] : 0);
    edge(x + cw, y, x + cw, y + ch, c < cols - 1 ? down[r][c + 1] : 0);
    edge(x + cw, y + ch, x, y + ch, r < rows - 1 ? across[r + 1][c] : 0);
    edge(x, y + ch, x, y, c ? -down[r][c] : 0);
    path.closePath();
    return path;
  }

  function build(img, memory) {
    const g = game;
    g.img = img;
    // Tall pictures use more rows than columns, so pieces stay near square.
    // A puzzle saved with the old shape keeps it, so no progress is lost.
    if (img.height > img.width && g.cols > g.rows && (!memory || memory.across.length === g.cols))
      [g.cols, g.rows] = [g.rows, g.cols];
    // Saved games from older grid sizes no longer fit: start those fresh
    if (memory && (!memory.across || memory.across.length !== g.rows ||
        !memory.down || memory.down.length !== g.rows ||
        !memory.order || memory.order.length !== g.total)) memory = undefined;
    g.cw = img.width / g.cols;
    g.ch = img.height / g.rows;
    g.pad = Math.ceil(Math.min(g.cw, g.ch) * .25);
    const coin = () => Math.random() < .5 ? 1 : -1;
    const table = () => Array.from({ length: g.rows }, () => Array.from({ length: g.cols }, coin));
    g.across = memory ? memory.across : table();
    g.down = memory ? memory.down : table();

    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      const piece = { r, c, path: outline(r, c), placed: false };
      const canvas = document.createElement('canvas');
      const scale = 240 / (Math.max(g.cw, g.ch) + 2 * g.pad);   // sharp, but light on memory
      canvas.width = Math.round((g.cw + 2 * g.pad) * scale);
      canvas.height = Math.round((g.ch + 2 * g.pad) * scale);
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      ctx.translate(g.pad - c * g.cw, g.pad - r * g.ch);
      ctx.save();
      ctx.clip(piece.path);
      ctx.drawImage(img, 0, 0);
      ctx.restore();
      ctx.lineWidth = 2 / scale;
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.stroke(piece.path);
      canvas.className = 'piece';
      piece.el = canvas;
      g.pieces.push(piece);
    }
    // Shuffle the tray order, or reuse the saved one
    let order = memory && memory.order;
    if (!order) {
      order = g.pieces.map((p, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    g.order = order;
    if (memory && memory.placed) {
      g.ms = memory.ms || 0;
      g.pieces.forEach((p, i) => { if (memory.placed[i]) { p.placed = true; g.left--; } });
    }
    if (g.total - g.left >= Math.ceil(g.total / 2)) g.smartShown = true;
    g.pieces.filter(p => !p.placed).forEach(p => stage.appendChild(p.el));
    last = performance.now();
    status();
    layout();
    save();
  }

  // ----- Placing the board and scattering the pieces on the same screen -----
  // Free areas around a board of the given size
  function areas(W, H, b) {
    const side = (W - b.w) / 2;
    if (H >= W) return [
      { x: 0, y: b.y + b.h + 6, w: W, h: H - b.y - b.h - 6 },
      { x: 0, y: 0, w: side, h: b.y + b.h + 6 },
      { x: b.x + b.w, y: 0, w: side, h: b.y + b.h + 6 }];
    return [
      { x: 0, y: 0, w: side, h: H },
      { x: b.x + b.w, y: 0, w: side, h: H },
      { x: b.x, y: b.y + b.h, w: b.w, h: H - b.y - b.h },
      { x: b.x, y: 0, w: b.w, h: b.y }];
  }

  // Pick the board size that gives both comfortable board spaces and pieces
  function plan(W, H) {
    const g = game, A = g.img.width / g.img.height;
    const widest = Math.min(W - 8, (H - 8) * A);
    let best;
    for (let t = 1; t >= .35; t -= .025) {
      const w = widest * t, h = w / A, s = w / g.img.width;
      const box = { x: (W - w) / 2, y: H >= W ? 4 : (H - h) / 2, w, h };
      const rects = areas(W, H, box);
      // Tighter spacing than the full piece size, so loose pieces sit
      // congested together instead of spreading over the whole screen
      const pw = (g.cw + .9 * g.pad) * s, ph = (g.ch + .9 * g.pad) * s;
      const room = f => rects.reduce((n, r) => n + Math.floor(r.w / (pw * f)) * Math.floor(r.h / (ph * f)), 0);
      let lo = 0, hi = 1;
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        if (room(mid) >= g.total) lo = mid; else hi = mid;
      }
      const core = Math.min(g.cw, g.ch) * s;
      const score = Math.min(core, core * lo * 1.3);
      if (lo && (!best || score > best.score)) {
        const f = Math.min(lo, .92); // loose pieces a touch smaller than board pieces
        best = { score, box, s, f, rects, pw: pw * f, ph: ph * f, W, H };
      }
    }
    return best;
  }

  function slotList(p) {
    // Candidate spots on a tight grid, then keep only the ones closest to
    // the board. Pieces end up congested around the board instead of
    // scattered to the far edges, where some used to slip below the screen.
    const cellW = p.pw * .86, cellH = p.ph * .86;
    const marginX = p.pw * .58, marginY = p.ph * .58;
    const clampSpot = spot => ({
      x: Math.min(p.W - marginX, Math.max(marginX, spot.x)),
      y: Math.min(p.H - marginY, Math.max(marginY, spot.y))
    });
    const candidates = [];
    p.rects.forEach(r => {
      const nx = Math.floor(r.w / cellW), ny = Math.floor(r.h / cellH);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
        candidates.push(clampSpot({ x: r.x + (i + .5) * r.w / nx, y: r.y + (j + .5) * r.h / ny }));
    });
    const b = p.box;
    const distanceToBoard = spot => {
      const dx = Math.max(b.x - spot.x, 0, spot.x - (b.x + b.w));
      const dy = Math.max(b.y - spot.y, 0, spot.y - (b.y + b.h));
      return Math.hypot(dx, dy);
    };
    candidates.sort((a, z) => distanceToBoard(a) - distanceToBoard(z));
    const slots = candidates.slice(0, game.total);
    // Very small screens: fall back to repeating the closest spots
    while (slots.length && slots.length < game.total) slots.push(slots[slots.length % candidates.length]);
    return slots.length ? slots : [clampSpot({ x: p.W / 2, y: p.H / 2 })];
  }

  // Show one piece centred on (x, y). k is screen pixels per picture pixel.
  function setPiece(piece, x, y, k) {
    const w = (game.cw + 2 * game.pad) * k, h = (game.ch + 2 * game.pad) * k;
    Object.assign(piece.el.style, { width: w + 'px', height: h + 'px', transform: `translate(${x - w / 2}px, ${y - h / 2}px)` });
    piece.x = x;
    piece.y = y;
  }

  function layout() {
    if (screen.hidden || !game || !game.img) return;
    cancelDrag();
    const g = game, W = stage.clientWidth, H = stage.clientHeight;
    const p = W && H && plan(W, H);
    if (!p) return;
    // Turning the phone re-scatters; small size changes keep your own arrangement
    const turned = g.portrait !== (H >= W);
    g.portrait = H >= W;
    g.view = { s: p.s, loose: p.s * p.f, W, H };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    Object.assign(board.style, { left: p.box.x + 'px', top: p.box.y + 'px', width: p.box.w + 'px', height: p.box.h + 'px' });
    board.width = Math.round(p.box.w * dpr);
    board.height = Math.round(p.box.h * dpr);
    const slots = slotList(p);
    // Pieces sit congested in the spots closest to the board. A piece the
    // player dropped somewhere keeps its place, but never half off-screen.
    const marginX = (g.cw + 2 * g.pad) * g.view.loose / 2 + 2;
    const marginY = (g.ch + 2 * g.pad) * g.view.loose / 2 + 2;
    g.order.forEach((index, n) => {
      const piece = g.pieces[index];
      if (turned) piece.own = null;
      const spot = piece.own ? { x: piece.own.x * W, y: piece.own.y * H } : slots[n % slots.length];
      const x = Math.min(W - marginX, Math.max(marginX, spot.x));
      const y = Math.min(H - marginY, Math.max(marginY, spot.y));
      if (!piece.placed) setPiece(piece, x, y, g.view.loose);
    });
    hint.hidden = !(g.portrait && g.img.width / g.img.height > 1.3);
    draw();
  }

  function draw() {
    const g = game, ctx = board.getContext('2d');
    const k = board.width / g.img.width;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    if (!g.left) return ctx.drawImage(g.img, 0, 0);
    ctx.fillStyle = '#e9f2ec';
    ctx.fillRect(0, 0, g.img.width, g.img.height);
    ctx.lineWidth = 1.5 / k;
    ctx.strokeStyle = '#9db8ab';
    g.pieces.forEach(p => ctx.stroke(p.path));
    g.pieces.filter(p => p.placed).forEach(p => {
      ctx.save();
      ctx.clip(p.path);
      ctx.drawImage(g.img, 0, 0);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,.7)';
      ctx.stroke(p.path);
    });
  }

  function status() {
    const placed = game.total - game.left;
    const percent = Math.floor(100 * placed / game.total);
    $('status').textContent = `${placed}/${game.total} placed · ${percent}% · ${formatTime(game.ms)}`;
    $('bar').style.width = 100 * placed / game.total + '%';
  }

  // ----- Timer: only runs while the puzzle is actually visible -----
  let ticks = 0;
  function tick() {
    const now = performance.now();
    if (game && game.img && game.left && !screen.hidden && !document.hidden && !document.querySelector('dialog[open]')) {
      // A sleeping phone freezes timers: never count that gap as play time
      game.ms += Math.min(now - last, 1000);
      status();
      if (++ticks % 25 === 0) save();
    }
    last = now;
  }
  setInterval(tick, 200);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelDrag(); save(); }
    else last = performance.now();
  });
  addEventListener('pagehide', save);

  // ----- Sound (made by code, so there are no sound files) -----
  let audio;
  function tone(freqs) {
    if (!Store.data.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      audio.resume();
      freqs.forEach((f, i) => {
        const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime + i * .12;
        o.frequency.value = f;
        v.gain.setValueAtTime(.15, t);
        v.gain.exponentialRampToValueAtTime(.001, t + .2);
        o.connect(v).connect(audio.destination);
        o.start(t);
        o.stop(t + .2);
      });
    } catch (e) { /* no sound on this device */ }
  }
  // "Tedau" meme sound, played when a piece snaps into its correct place.
  const tedau = new Audio('assets/sounds/tedau.mp3');
  tedau.preload = 'auto';
  tedau.volume = .9;
  function playTedau() {
    if (!Store.data.sound) return;
    try {
      tedau.currentTime = 0;
      const playing = tedau.play();
      if (playing) playing.catch(() => { /* browser blocked it: stay silent */ });
    } catch (e) { /* no sound on this device */ }
  }
  // "Bah! Ki smart!" crowd voice + meme picture, once half the puzzle is solved.
  const bahSmart = new Audio('assets/sounds/bah-ki-smart.mp3');
  bahSmart.preload = 'auto';
  bahSmart.volume = .95;
  const popTimers = [];
  function hidePops() {
    popTimers.splice(0).forEach(clearTimeout);
    ['smart-pop', 'nice-pop'].forEach(id => { $(id).hidden = true; $(id).classList.remove('hide'); });
    [bahSmart, niceSound].forEach(a => a.pause());
  }
  function showPop(popId, sound) {
    hidePops();
    const pop = $(popId);
    pop.hidden = false;
    pop.classList.remove('hide');
    const img = pop.querySelector('img');
    // Restart the Nice GIF from frame one so it stays in sync with the voice
    // (a hidden GIF otherwise keeps looping from page load).
    if (popId === 'nice-pop') {
      const src = img.dataset.src || img.src;
      img.dataset.src = src;
      img.removeAttribute('src');
      void img.offsetWidth;
      img.src = src;
    }
    img.style.animation = 'none';
    void img.offsetWidth; // restart the pop-in animation
    img.style.animation = '';
    if (Store.data.sound) {
      try {
        sound.currentTime = 0;
        const playing = sound.play();
        if (playing) playing.catch(() => { /* browser blocked it: stay silent */ });
      } catch (e) { /* no sound on this device */ }
    }
    popTimers.push(setTimeout(() => {
      pop.classList.add('hide');
      popTimers.push(setTimeout(() => { pop.hidden = true; pop.classList.remove('hide'); }, 350));
    }, 3200));
  }
  const showSmartPop = () => showPop('smart-pop', bahSmart);
  // Michael Rosen "Nice!" GIF + voice, at the end of every round.
  const niceSound = new Audio('assets/sounds/nice.mp3');
  niceSound.preload = 'auto';
  niceSound.volume = .95;
  const showNicePop = () => showPop('nice-pop', niceSound);
  // iPhones only let a sound play later if it was first started by a touch
  addEventListener('pointerup', () => {
    [tedau, bahSmart, niceSound].forEach(a => {
      if (!a.paused) return;
      a.muted = true;
      const playing = a.play();
      const reset = () => { a.pause(); a.currentTime = 0; a.muted = false; };
      if (playing) playing.then(reset, () => { a.muted = false; }); else reset();
    });
  }, { once: true, capture: true });
  const soundLabel = () => { $('sound').textContent = 'Sound: ' + (Store.data.sound ? 'On' : 'Off'); };
  soundLabel();
  $('sound').onclick = () => { Store.data.sound = !Store.data.sound; Store.write(); soundLabel();
    if (!Store.data.sound) [tedau, bahSmart, niceSound].forEach(a => a.pause());
    tone([660]); };

  // ----- Finishing -----
  function finish() {
    tick();
    const best = Store.data.best[game.key], record = !best || game.ms < best;
    if (record) Store.data.best[game.key] = game.ms;
    delete Store.data.saved[game.key];
    Store.write();
    status();
    renderCards();
    const scene = game.scene, nextRound = SCENARIOS[scene.number];
    $('done-title').textContent = scene.quiet ? 'Round complete' : nextRound ? 'Congratulations!' : 'You finished all 10 rounds!';
    $('next').hidden = !nextRound;
    if (nextRound) $('next').textContent = `Next: Round ${nextRound.number}`;
    $('done-img').src = game.scene.full;
    $('done-info').textContent = `${game.scene.title} · ${game.name} · ${game.total} pieces`;
    $('done-time').textContent = `Time ${formatTime(game.ms)}` + (record ? ' — new best!' : ` · Best ${formatTime(best)}`);
    done.querySelectorAll('.confetti').forEach(c => c.remove());
    for (let i = 0; i < (scene.quiet ? 0 : 40); i++) {
      const c = document.createElement('i');
      c.className = 'confetti';
      c.style.cssText = `left:${Math.random() * 100}%;background:hsl(${i * 37} 60% 68%);animation-delay:${Math.random() * .8}s`;
      done.appendChild(c);
    }
    // Last piece: tedau first. Then the "Nice!" GIF pops up with the voice,
    // and only after that the finish screen appears, so the finger that
    // dropped the last piece cannot press a button by accident.
    const finished = game;
    setTimeout(() => {
      if (game !== finished || screen.hidden) return;
      showNicePop();
    }, 1000);
    setTimeout(() => {
      if (game !== finished || screen.hidden) return;
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      done.showModal();
    }, 4600);
  }

  done.addEventListener('cancel', e => e.preventDefault());

  // ----- Dragging -----
  const sideways = () => matchMedia('(orientation: landscape)').matches;

  // The piece under the finger (top one first), else the closest one nearby
  const probe = document.createElement('canvas').getContext('2d');
  function pieceAt(x, y) {
    const g = game, k = g.view.loose;
    const topDown = [...stage.querySelectorAll('.piece')].reverse()
      .map(el => g.pieces.find(p => p.el === el)).filter(p => p && !p.placed);
    const under = topDown.find(p => probe.isPointInPath(p.path,
      (x - p.x) / k + (p.c + .5) * g.cw, (y - p.y) / k + (p.r + .5) * g.ch));
    if (under) return under;
    let found = null, nearest = Math.max(24, Math.max(g.cw, g.ch) * k * .7);
    topDown.forEach(p => {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < nearest) { nearest = d; found = p; }
    });
    return found;
  }

  stage.addEventListener('pointerdown', e => {
    if (drag || e.button > 0 || !game || !game.view || !game.left) return;
    const room = stage.getBoundingClientRect();
    const piece = pieceAt(e.clientX - room.left, e.clientY - room.top);
    if (!piece) return;
    drag = { piece, room, id: e.pointerId, x: e.clientX, y: e.clientY, fromX: piece.x, fromY: piece.y,
             dx: piece.x - (e.clientX - room.left), dy: piece.y - (e.clientY - room.top),
             touch: e.pointerType !== 'mouse', moved: false };
  });

  // Let a piece slide, not jump, to its next position
  function glide(piece) {
    piece.el.classList.add('glide');
    setTimeout(() => piece.el.classList.remove('glide'), 200);
  }

  // With a finger, show the piece beside the fingertip so it is not hidden
  function follow(clientX, clientY) {
    const g = game, p = drag.piece;
    let x = clientX - drag.room.left, y = clientY - drag.room.top;
    if (!drag.touch) { x += drag.dx; y += drag.dy; }
    else if (sideways()) x -= (g.cw + 2 * g.pad) * g.view.s / 2 + 24;
    else y -= (g.ch + 2 * g.pad) * g.view.s / 2 + 24;
    setPiece(p, x, y, g.view.s);
  }

  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.moved = true;
      drag.piece.el.classList.add('held');
    }
    follow(e.clientX, e.clientY);
  }

  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) { drag = null; return; }
    follow(e.clientX, e.clientY);
    const g = game, p = drag.piece, x = p.x, y = p.y;
    const bx = board.offsetLeft, by = board.offsetTop, bw = board.offsetWidth, bh = board.offsetHeight;
    const cw = bw / g.cols, ch = bh / g.rows;
    const off = Math.hypot(x - (bx + (p.c + .5) * cw), y - (by + (p.r + .5) * ch));
    if (off <= Math.max(14, Math.min(cw, ch) * .45)) {
      p.el.classList.remove('held');
      drag = null;
      return snap(p);
    }
    // Wrong place on the board: go back. Anywhere else: stay where it was dropped.
    if (x > bx && x < bx + bw && y > by && y < by + bh) return cancelDrag();
    // Keep the whole piece on screen, so it cannot fall below and get lost
    const edgeX = (g.cw + 2 * g.pad) * g.view.loose / 2 + 2;
    const edgeY = (g.ch + 2 * g.pad) * g.view.loose / 2 + 2;
    const nx = Math.min(g.view.W - edgeX, Math.max(edgeX, x)), ny = Math.min(g.view.H - edgeY, Math.max(edgeY, y));
    p.el.classList.remove('held');
    glide(p);
    setPiece(p, nx, ny, g.view.loose);
    p.own = { x: nx / g.view.W, y: ny / g.view.H };
    stage.appendChild(p.el);   // last moved piece sits on top
    drag = null;
  }

  function snap(piece) {
    piece.placed = true;
    game.left--;
    status();
    // Slide into the exact spot, then become part of the board
    const current = game, v = game.view;
    const cw = board.offsetWidth / game.cols, ch = board.offsetHeight / game.rows;
    glide(piece);
    setPiece(piece, board.offsetLeft + (piece.c + .5) * cw, board.offsetTop + (piece.r + .5) * ch, v.s);
    setTimeout(() => { piece.el.remove(); if (game === current) draw(); }, 180);
    if (navigator.vibrate) navigator.vibrate(25);
    playTedau();
    // Halfway there: celebrate with "Bah! Ki smart!" (once per game).
    // A resumed game already past halfway does not pop again.
    const placedCount = game.total - game.left;
    if (!game.smartShown && placedCount >= Math.ceil(game.total / 2)) {
      game.smartShown = true;
      setTimeout(() => { if (game === current && !screen.hidden) showSmartPop(); }, 600);
    }
    if (game.left) save(); else finish();
  }

  function cancelDrag() {
    if (!drag) return;
    const { piece, fromX, fromY, moved } = drag;
    drag = null;
    if (moved) {
      piece.el.classList.remove('held');
      glide(piece);
      setPiece(piece, fromX, fromY, game.view.loose);
    }
  }

  addEventListener('pointermove', move);
  addEventListener('pointerup', release);
  addEventListener('pointercancel', cancelDrag);
  // Stop the browser scrolling or zooming while a piece is in the hand
  document.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });
  screen.addEventListener('contextmenu', e => e.preventDefault());
  new ResizeObserver(layout).observe(stage);

  // ----- Buttons and navigation -----
  function show(playing) {
    screen.hidden = !playing;
    document.body.classList.toggle('playing', playing);
  }
  $('home-btn').onclick = () => { location.hash = 'scenarios'; };
  $('picture-btn').onclick = () => { tick(); $('preview-img').src = game.scene.full; preview.showModal(); };
  $('preview-close').onclick = () => preview.close();
  $('pause-btn').onclick = () => { tick(); $('pause').showModal(); };
  $('resume').onclick = () => { last = performance.now(); $('pause').close(); };
  $('pause').addEventListener('close', () => { last = performance.now(); });
  // Start the same level again. newMix gives new shapes and new tray order.
  function again(newMix) {
    const { across, down, order, levelKey, key } = game;
    delete Store.data.saved[key];
    scene = game.scene;
    game = null;
    start(levelKey, newMix || !order ? undefined : { across, down, order });
  }
  $('shuffle').onclick = () => { $('pause').close(); again(true); };
  $('restart-btn').onclick = () => { tick(); $('confirm').showModal(); };
  $('confirm-no').onclick = () => $('confirm').close();
  $('confirm-yes').onclick = () => { $('confirm').close(); again(false); };
  $('again').onclick = () => { done.close(); again(true); };
  $('next').onclick = () => { done.close(); location.hash = 'scenarios'; openChooser(SCENARIOS[game.scene.number]); };
  $('leave').onclick = () => { done.close(); location.hash = 'scenarios'; };

  // The Android Back button returns to the homepage
  addEventListener('hashchange', () => {
    if (location.hash === '#play') {
      if (game && !game.left) location.replace('#scenarios');   // already finished
      else if (game) { show(true); layout(); }
      return;
    }
    if (screen.hidden) return;
    cancelDrag();
    hidePops();
    save();
    document.querySelectorAll('dialog[open]:not(#chooser)').forEach(d => d.close());
    show(false);
    document.getElementById(location.hash.slice(1) || 'home')?.scrollIntoView();
  });
  // A refreshed page has no game yet, so go back to the list
  if (location.hash === '#play') location.replace('#scenarios');
})();
