// Saves best times, unfinished puzzles and the sound setting in this browser only.
const Store = (function () {
  const KEY = 'puzzleworld.rounds';
  let data = { best: {}, saved: {}, sound: true };
  try {
    const old = JSON.parse(localStorage.getItem(KEY));
    if (old) data = Object.assign(data, old);
  } catch (e) { /* storage blocked or damaged: start fresh */ }
  return {
    data,
    write() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* game still works */ } }
  };
})();

function formatTime(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
