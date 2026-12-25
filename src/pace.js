// Picture quality that follows the speed of the machine.
const SLOW = 27, QUICK = 21, GAIN = .92;      // milliseconds per frame; a step has to bring at least 8 %

// knobs: [{get, set, low}], the first one is turned first; each starts at its best.
// The answer takes the milliseconds of one frame.
export function createPace(knobs) {
  let frames = 0, spent = 0, tried = null, calm = 0, patience = 8;
  for (const k of knobs) Object.assign(k, {high: k.get(), vain: 0});
  return ms => {
    spent += ms;
    if (++frames < 90 && spent < 5000) return;
    const mean = spent / frames;
    frames = spent = 0;
    // A step that gained nothing is taken back: the browser may hold the frames at 30 a second to save energy.
    if (tried && mean > tried.mean * GAIN) { tried.knob.set(tried.was); tried.knob.vain = mean; }
    tried = null;
    if (mean > SLOW) {
      calm = 0;
      const knob = knobs.find(k => k.get() > k.low && mean > k.vain * 1.25);
      if (!knob) return;
      tried = {knob, mean, was: knob.get()};
      knob.set(Math.max(knob.low, tried.was * .75));
    } else if (mean < QUICK && ++calm >= patience) {
      // Quick for a while: back up one step, and wait twice as long before the next one.
      const knob = knobs.findLast(k => k.get() < k.high);
      calm = 0;
      if (knob) { knob.set(Math.min(knob.high, knob.get() / .75)); patience *= 2; }
    }
  };
}
