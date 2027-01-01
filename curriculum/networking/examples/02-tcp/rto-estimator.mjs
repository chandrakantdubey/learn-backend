// The retransmission timeout estimator of RFC 6298, section 2, and the back-off of section 5.5.
import assert from 'node:assert/strict';

const ALPHA = 1 / 8, BETA = 1 / 4, K = 4, G = 1; // G: clock granularity in ms
const MAX_RTO = 60_000; // RFC 6298 allows a maximum of at least 60 seconds

class RtoEstimator {
  srtt = null;
  rttvar = null;

  sample(r) {
    if (this.srtt === null) { // first measurement (section 2.2)
      this.srtt = r;
      this.rttvar = r / 2;
    } else { // later measurements (section 2.3): RTTVAR first, using the old SRTT
      this.rttvar = (1 - BETA) * this.rttvar + BETA * Math.abs(this.srtt - r);
      this.srtt = (1 - ALPHA) * this.srtt + ALPHA * r;
    }
    return this.rto();
  }

  rto() { return this.srtt + Math.max(G, K * this.rttvar); }
}

const est = new RtoEstimator();
const expected = [300.0, 272.5, 240.938, 429.883, 376.460];
[100, 120, 90, 300, 100].forEach((r, i) => {
  const rto = est.sample(r);
  console.log(`rtt ${String(r).padStart(3)} ms -> srtt ${est.srtt.toFixed(3).padStart(7)}  rttvar ${est.rttvar.toFixed(3).padStart(6)}  rto ${rto.toFixed(3).padStart(7)}`);
  assert.ok(Math.abs(rto - expected[i]) < 0.001, `rtt ${r}: ${rto} != ${expected[i]}`);
});

let rto = est.rto();
const waits = [];
for (let i = 0; i < 3; i++) { // each timeout doubles the RTO (section 5.5)
  rto = Math.min(rto * 2, MAX_RTO);
  waits.push(rto);
}
console.log('after 3 timeouts:', waits.map((w) => `${w.toFixed(1)} ms`).join(', '));
assert.ok(Math.abs(waits[2] - 376.460 * 8) < 0.01);
console.log('ok');
