// Builds the round list and the homepage artwork.

// 1. Rounds. A round unlocks when the one before it is completed at any level.
const grid = document.getElementById('scenario-grid');
const isDone = scene => Object.keys(Store.data.best).some(k => k.startsWith(scene.id + ':'));
const isOpen = scene => scene.number === 1 || isDone(SCENARIOS[scene.number - 2]);

function renderCards() {
  grid.textContent = '';
  SCENARIOS.forEach(scene => {
    const open = isOpen(scene), done = isDone(scene);
    const item = document.createElement('li');
    item.className = done ? 'completed' : open ? 'open' : 'locked';
    item.innerHTML = '<div class="pic"><img loading="lazy" alt=""></div><h3></h3><span></span><button type="button"></button>';
    item.querySelector('img').src = scene.thumb;
    item.querySelector('h3').textContent = scene.title;
    item.querySelector('span').textContent = done ? '✓ Completed' : open ? 'Ready to play' : `Complete Round ${scene.number - 1} first`;
    const button = item.querySelector('button');
    button.textContent = open ? 'Play' : '🔒 Locked';
    button.disabled = !open;
    button.onclick = () => openChooser(scene);
    grid.appendChild(item);
  });
  const count = SCENARIOS.filter(isDone).length;
  document.getElementById('progress-text').textContent = `${count} of ${SCENARIOS.length} rounds completed`;
}
renderCards();

// 2. Hero artwork: a 3 x 3 jigsaw with matching tabs and blanks
(function drawHero() {
  const svg = document.getElementById('hero-art');
  const size = 100;
  const colours = ['#8fc1b5', '#f2c6a0', '#a8d5ba', '#f6dfa7', '#eeb4b8', '#a9cce3', '#c3d9a4', '#cdb4db', '#f4b183'];

  // One edge from (x1,y1) to (x2,y2). bump: 1 or -1 for a knob, 0 for a flat border.
  function edge(x1, y1, x2, y2, bump) {
    if (!bump) return `L ${x2} ${y2}`;
    const dx = x2 - x1, dy = y2 - y1;
    const p = (along, out) => `${x1 + dx * along + dy * out * bump} ${y1 + dy * along - dx * out * bump}`;
    return `L ${p(.36, 0)} C ${p(.46, .02)} ${p(.28, .24)} ${p(.5, .24)} ` +
           `C ${p(.72, .24)} ${p(.54, .02)} ${p(.64, 0)} L ${x2} ${y2}`;
  }

  // Shared edges get one direction, so neighbouring pieces always fit.
  const across = (row, col) => ((row + col) % 2 ? 1 : -1);
  const down = (row, col) => ((row + col) % 2 ? -1 : 1);

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const x = col * size, y = row * size, r = x + size, b = y + size;
      const d = `M ${x} ${y} ` +
        edge(x, y, r, y, row === 0 ? 0 : across(row, col)) +
        edge(r, y, r, b, col === 2 ? 0 : down(row, col + 1)) +
        edge(r, b, x, b, row === 2 ? 0 : -across(row + 1, col)) +
        edge(x, b, x, y, col === 0 ? 0 : -down(row, col)) + 'Z';
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', colours[row * 3 + col]);
      path.setAttribute('stroke', '#fff');
      path.setAttribute('stroke-width', '2');
      // Lift one corner piece out so it looks ready to be placed
      if (row === 0 && col === 2) path.setAttribute('transform', 'translate(16 -16) rotate(8 250 50)');
      svg.appendChild(path);
    }
  }
})();
