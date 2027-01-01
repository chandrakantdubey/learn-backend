import { createHash } from 'node:crypto';

export function optimalParams(n, p) {
  const m = Math.ceil((-n * Math.log(p)) / Math.LN2 ** 2);
  const k = Math.ceil((m / n) * Math.LN2);
  return { bits: m, hashes: k };
}

export function createBloom({ bits, hashes }) {
  const array = new Uint8Array(Math.ceil(bits / 8));
  let set = 0;

  function positions(key) {
    const digest = createHash('sha1').update(String(key)).digest();
    const h1 = digest.readUInt32BE(0);
    const h2 = digest.readUInt32BE(4);
    const out = [];
    for (let i = 0; i < hashes; i++) out.push((h1 + i * h2) % bits);
    return out;
  }

  return {
    add(key) {
      for (const pos of positions(key)) {
        const mask = 1 << (pos & 7);
        if (!(array[pos >> 3] & mask)) {
          array[pos >> 3] |= mask;
          set++;
        }
      }
    },
    has(key) {
      return positions(key).every((pos) => array[pos >> 3] & (1 << (pos & 7)));
    },
    get bitsSet() {
      return set;
    },
  };
}
