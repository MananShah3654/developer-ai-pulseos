/**
 * Time and identity generation as injected ports.
 *
 * Domain factories take `now` and ids as inputs rather than reading the clock
 * or generating randomness themselves, which keeps them pure and makes every
 * transition reproducible in a test.
 */

export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

export function fixedClock(instant: Date): Clock {
  return { now: () => instant };
}
