function split(path) {
  const parts = path.split('/');
  parts.shift(); // leading empty segment
  if (parts.length && parts[parts.length - 1] === '') parts.pop(); // trailing slash
  return parts;
}

export function createRouter() {
  const routes = [];

  function shape(segments) {
    return segments.map((s) => (s.startsWith(':') ? ':' : s)).join('/');
  }

  // Returns captured raw params or null. Static segments score higher than params.
  function matchRoute(route, segments) {
    if (route.segments.length !== segments.length) return null;
    const raw = {};
    let score = 0;
    for (let i = 0; i < segments.length; i++) {
      const want = route.segments[i];
      if (want.startsWith(':')) {
        if (segments[i] === '') return null;
        raw[want.slice(1)] = segments[i];
      } else if (want === segments[i]) {
        score += 1 << (segments.length - i); // earlier static segments weigh more
      } else {
        return null;
      }
    }
    return { raw, score };
  }

  return {
    add(method, pattern, handler) {
      const segments = split(pattern);
      const m = method.toUpperCase();
      const key = `${m} ${shape(segments)}`;
      if (routes.some((r) => r.key === key)) throw new Error(`duplicate route ${key}`);
      routes.push({ key, method: m, segments, handler });
    },

    match(method, path) {
      const m = method.toUpperCase();
      const segments = split(path);
      const candidates = [];
      for (const route of routes) {
        const hit = matchRoute(route, segments);
        if (hit) candidates.push({ route, ...hit });
      }
      if (candidates.length === 0) return { status: 404 };

      const wanted = m === 'HEAD' ? ['HEAD', 'GET'] : [m];
      for (const methodName of wanted) {
        const best = candidates
          .filter((c) => c.route.method === methodName)
          .sort((a, b) => b.score - a.score)[0];
        if (!best) continue;
        const params = {};
        try {
          for (const [k, v] of Object.entries(best.raw)) params[k] = decodeURIComponent(v);
        } catch {
          return { status: 400 };
        }
        return { handler: best.route.handler, params };
      }

      const allow = new Set(candidates.map((c) => c.route.method));
      if (allow.has('GET')) allow.add('HEAD');
      return { status: 405, allow: [...allow].sort() };
    },
  };
}
