# The retransmission timeout estimator of RFC 6298, section 2, and the back-off of section 5.5.
ALPHA, BETA, K, G = 1 / 8, 1 / 4, 4, 1  # G: clock granularity in ms
MAX_RTO = 60_000  # RFC 6298 allows a maximum of at least 60 seconds


class RtoEstimator:
    def __init__(self):
        self.srtt = None
        self.rttvar = None

    def sample(self, r):
        if self.srtt is None:  # first measurement (section 2.2)
            self.srtt, self.rttvar = r, r / 2
        else:  # later measurements (section 2.3): RTTVAR first, using the old SRTT
            self.rttvar = (1 - BETA) * self.rttvar + BETA * abs(self.srtt - r)
            self.srtt = (1 - ALPHA) * self.srtt + ALPHA * r
        return self.rto()

    def rto(self):
        return self.srtt + max(G, K * self.rttvar)


est = RtoEstimator()
expected = [300.0, 272.5, 240.938, 429.883, 376.460]
for r, want in zip([100, 120, 90, 300, 100], expected):
    rto = est.sample(r)
    print(f"rtt {r:>3} ms -> srtt {est.srtt:7.3f}  rttvar {est.rttvar:6.3f}  rto {rto:7.3f}")
    assert abs(rto - want) < 0.001, (r, rto, want)

rto = est.rto()
waits = []
for _ in range(3):  # each timeout doubles the RTO (section 5.5)
    rto = min(rto * 2, MAX_RTO)
    waits.append(rto)
print("after 3 timeouts:", ", ".join(f"{w:.1f} ms" for w in waits))
assert abs(waits[2] - 376.460 * 8) < 0.01
print("ok")
