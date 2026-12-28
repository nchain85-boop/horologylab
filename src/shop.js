// The made-up shop: what each choice costs, how long it takes, how deep the water is.
export const CASE_PRICE = [18400, 31200, 22600], DIAL_PRICE = [0, 1400, 900], CASE_WEEKS = [9, 12, 11], DIAL_WEEKS = [0, 3, 1], MAX_DEPTH = 300;
export const price = (c, d) => CASE_PRICE[c] + DIAL_PRICE[d], weeks = (c, d) => CASE_WEEKS[c] + DIAL_WEEKS[d];
export const pounds = n => '\u00a3' + String(n).replace(/\B(?=(\d{3})+$)/g, ',');
export const bars = m => 1 + m / 10;                      // sea water: about one more bar every ten metres
export const zone = m => m < 5 ? 0 : m < 40 ? 1 : m < 200 ? 2 : m < 299.5 ? 3 : 4;
/** A steady number from 1 to 72 for this visitor and this choice. */
export const number = (seed, c, d) => { let h = (seed ^ (c * 97 + d * 31 + 7)) >>> 0; h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h ^= h >>> 12; return (h >>> 0) % 72 + 1; };
