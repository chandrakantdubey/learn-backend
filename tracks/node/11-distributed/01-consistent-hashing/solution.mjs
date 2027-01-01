import { createHash } from 'node:crypto';

const hash = (s) => createHash('sha1').update(s).digest().readUInt32BE(0);

export function createRing({ vnodes = 100 } = {}) {
  const members = new Set();
  let points = []; // sorted [position, node]

  function rebuild() {
    points = [];
    for (const name of members) {
      for (let i = 0; i < vnodes; i++) points.push([hash(`${name}#${i}`), name]);
    }
    points.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  }

  function firstIndex(pos) {
    let lo = 0;
    let hi = points.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (points[mid][0] < pos) lo = mid + 1;
      else hi = mid;
    }
    return lo === points.length ? 0 : lo;
  }

  return {
    addNode(name) {
      if (members.has(name)) return;
      members.add(name);
      rebuild();
    },
    removeNode(name) {
      if (members.delete(name)) rebuild();
    },
    getNode(key) {
      if (points.length === 0) return undefined;
      return points[firstIndex(hash(String(key)))][1];
    },
    getNodes(key, n) {
      if (points.length === 0) return [];
      const out = [];
      const start = firstIndex(hash(String(key)));
      for (let i = 0; i < points.length && out.length < n; i++) {
        const node = points[(start + i) % points.length][1];
        if (!out.includes(node)) out.push(node);
      }
      return out;
    },
    get nodes() {
      return [...members];
    },
  };
}
