const NAME = /^[a-zA-Z_:][a-zA-Z0-9_:]*$/;
const LABEL = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

const escapeHelp = (s) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
const escapeValue = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');

export function createRegistry() {
  const metrics = [];
  const names = new Set();

  function declare({ name, help, labelNames = [] }, type) {
    if (!NAME.test(name)) throw new Error(`invalid metric name ${name}`);
    if (names.has(name)) throw new Error(`duplicate metric ${name}`);
    for (const l of labelNames) {
      if (!LABEL.test(l) || l.startsWith('__') || l === 'le') throw new Error(`invalid label name ${l}`);
    }
    names.add(name);
    const metric = { name, help, type, labelNames, series: new Map() };
    metrics.push(metric);
    return metric;
  }

  function seriesFor(metric, labels, init) {
    const keys = Object.keys(labels);
    if (keys.length !== metric.labelNames.length || !keys.every((k) => metric.labelNames.includes(k))) {
      throw new Error(`${metric.name} expects labels: ${metric.labelNames.join(', ') || '(none)'}`);
    }
    const values = metric.labelNames.map((l) => String(labels[l]));
    const id = JSON.stringify(values);
    if (!metric.series.has(id)) metric.series.set(id, { values, ...init() });
    return metric.series.get(id);
  }

  const labelText = (metric, values, extra = []) => {
    const pairs = [...metric.labelNames.map((l, i) => [l, values[i]]), ...extra];
    return pairs.length ? `{${pairs.map(([k, v]) => `${k}="${escapeValue(v)}"`).join(',')}}` : '';
  };

  return {
    counter(options) {
      const m = declare(options, 'counter');
      if (m.labelNames.length === 0) seriesFor(m, {}, () => ({ value: 0 }));
      return {
        inc(labels = {}, by = 1) {
          if (by < 0) throw new RangeError('counters can only increase');
          seriesFor(m, labels, () => ({ value: 0 })).value += by;
        },
      };
    },
    gauge(options) {
      const m = declare(options, 'gauge');
      if (m.labelNames.length === 0) seriesFor(m, {}, () => ({ value: 0 }));
      return {
        set: (labels, value) => { seriesFor(m, labels ?? {}, () => ({ value: 0 })).value = value; },
        inc: (labels = {}, by = 1) => { seriesFor(m, labels, () => ({ value: 0 })).value += by; },
        dec: (labels = {}, by = 1) => { seriesFor(m, labels, () => ({ value: 0 })).value -= by; },
      };
    },
    histogram(options) {
      const { buckets } = options;
      if (!Array.isArray(buckets) || buckets.length === 0 || buckets.some((b, i) => !Number.isFinite(b) || (i > 0 && b <= buckets[i - 1]))) {
        throw new RangeError('buckets must be strictly increasing finite numbers');
      }
      const m = declare(options, 'histogram');
      m.buckets = buckets;
      return {
        observe(labels, value) {
          const s = seriesFor(m, labels ?? {}, () => ({ counts: buckets.map(() => 0), sum: 0, count: 0 }));
          buckets.forEach((b, i) => { if (value <= b) s.counts[i]++; });
          s.sum += value;
          s.count++;
        },
      };
    },
    render() {
      const out = [];
      for (const m of metrics) {
        out.push(`# HELP ${m.name} ${escapeHelp(m.help ?? '')}`, `# TYPE ${m.name} ${m.type}`);
        for (const s of m.series.values()) {
          if (m.type === 'histogram') {
            m.buckets.forEach((b, i) => out.push(`${m.name}_bucket${labelText(m, s.values, [['le', String(b)]])} ${s.counts[i]}`));
            out.push(`${m.name}_bucket${labelText(m, s.values, [['le', '+Inf']])} ${s.count}`);
            out.push(`${m.name}_sum${labelText(m, s.values)} ${s.sum}`);
            out.push(`${m.name}_count${labelText(m, s.values)} ${s.count}`);
          } else {
            out.push(`${m.name}${labelText(m, s.values)} ${s.value}`);
          }
        }
      }
      return `${out.join('\n')}\n`;
    },
  };
}
