// The 10 rounds, in the order they unlock. Pictures: assets/images/full/round-N.jpg
const SCENARIOS = Array.from({ length: 10 }, (_, i) => {
  const id = `round-${i + 1}`;
  return {
    id, number: i + 1, title: `Round ${i + 1}`,
    quiet: i === 3,   // round 4 is a real tragedy: no confetti or fanfare
    thumb: `assets/images/thumbs/${id}.jpg`,
    full: `assets/images/full/${id}.jpg`
  };
});
