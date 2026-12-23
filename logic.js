function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function weekKey(date = new Date()) {
  const monday = new Date(date.getTime());
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  return dayKey(monday);
}

// Counts follow the travel priority order. Current inventory already excludes exchanges.
function plan(counts, goal, exchanged) {
  const ready = Math.min(...counts);
  const remaining = Math.max(0, goal - exchanged);
  const needed = counts.map(count => Math.max(0, remaining - count));
  return {
    ready,
    remaining,
    missing: Math.max(0, remaining - ready),
    needed,
    next: needed.findIndex(amount => amount > 0),
    surplus: Math.max(0, ready - remaining)
  };
}
