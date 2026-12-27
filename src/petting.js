// Stroking an animal: the hiker walks up to its side, bends down to the small ones, and the hand goes from the head along the back.
import * as T from 'three';

const {sin, cos, hypot, max, min} = Math, REACH = 2.2;

export function createPetting(animals, state) {
  const coat = [0, 1, 2].map(() => new T.Vector3()), hand = Object.assign(new T.Vector4(), {flat: true, left: false}), at = new T.Vector3();
  let pet = null, held = 0, clock = 0, bend = 0;

  // Beside its shoulder, on the side where the hiker is.
  function place(a) {
    const {wide} = animals.beside(a, state.body.x, -state.body.z), s = sin(a.heading), c = cos(a.heading), side = (state.body.x - a.x) * c - (-state.body.z - a.n) * s < 0 ? -1 : 1;
    animals.coat(a, coat);
    const x = coat[1].x, n = -coat[1].z, away = wide + .33 + bend * .2;
    // With the head of the animal on the right, the left hand reaches along the whole back, and the other way round.
    if (held < .05) hand.left = side > 0;
    return {x: x + c * side * away, n: n - s * side * away, face: {x, n}};
  }
  function end() {
    if (!pet) return;
    pet.petted = false;
    // It stands for a moment longer and then goes its own way.
    pet.rest = 1.5 + Math.random() * 1.5;
    pet.leaves = 12 + Math.random() * 8;
    if (state.errand?.pet) state.errand = null;
    pet = null;
  }

  return {
    get on() { return Boolean(pet); },
    get choice() { return state.mode === 'hiker' && !state.travel && !state.swimming && !state.diving && !state.inside && !state.asleep && !state.seated ? animals.closest(state.body, REACH)?.a || null : null; },
    toggle() {
      if (pet) { end(); return false; }
      pet = this.choice;
      if (!pet) return false;
      pet.petted = true;
      clock = 0;
      state.errand = {...place(pet), near: .16, time: 0, stand: true, pet: true};
      return true;
    },
    // After the hiker and the animals have moved; a step of one's own ends it.
    update(dt) {
      if (pet && (!state.errand?.pet || !animals.living.includes(pet))) end();
      if (pet) {
        const {x, n, face} = place(pet), e = state.errand;
        Object.assign(e, {x, n, face});
        const low = min(coat[1].y, coat[2].y) - state.body.y;
        bend += ((e.there ? min(1.7, max(0, (1.12 - low) / .52)) : 0) - bend) * min(1, dt * 3.5);
        held += ((e.ready ? 1 : 0) - held) * min(1, dt * 4);
        clock += dt * (e.ready ? 1 : 0);
        // Slowly with the hair, quickly back.
        const k = clock * .42 % 1, u = k < .72 ? k / .72 : 1 - (k - .72) / .28, q = u * u * (3 - 2 * u) * 1.7 + .1;
        q < 1 ? at.lerpVectors(coat[0], coat[1], q) : at.lerpVectors(coat[1], coat[2], q - 1);
        // On the way back the hand is lifted.
        at.y += .005 + (k < .72 ? 0 : sin((k - .72) / .28 * Math.PI) * .1);
        hand.set(at.x, at.y, at.z, held);
      } else {
        held = max(0, held - dt * 4);
        bend += (0 - bend) * min(1, dt * 4);
        hand.w = held;
      }
      state.bend = bend > .01 ? bend : 0;
      if (held > .01) state.hold = hand; else if (state.hold === hand) state.hold = null;
      return hypot(state.body.x - at.x, state.body.z - at.z);
    }
  };
}
