// What is chosen in the information window, kept in the browser for the next visit: the keys at the start (0 or 1),
// how often stones and avalanches come down and how many animals there are (0 none, 1 some, 2 many).
const KEY = 'tatrarian', LEVELS = {hint: 2, slides: 3, animals: 3};

// storage: a function, because a browser that blocks it throws when it is only touched.
export function createSettings(storage) {
  const now = {hint: 1, slides: 1, animals: 1};
  try {
    const kept = JSON.parse(storage().getItem(KEY));
    for (const k in now) if (Number.isInteger(kept?.[k]) && kept[k] >= 0 && kept[k] < LEVELS[k]) now[k] = kept[k];
  } catch { /* the first choices stay */ }
  return {
    now,
    set(k, value) {
      now[k] = value;
      try { storage().setItem(KEY, JSON.stringify(now)); } catch { /* for this visit only */ }
    }
  };
}
