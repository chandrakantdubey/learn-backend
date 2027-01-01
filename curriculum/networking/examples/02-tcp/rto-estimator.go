// The retransmission timeout estimator of RFC 6298, section 2, and the back-off of section 5.5.
package main

import (
	"fmt"
	"log"
	"math"
)

const (
	alpha  = 1.0 / 8
	beta   = 1.0 / 4
	k      = 4
	g      = 1.0   // clock granularity in ms
	maxRTO = 60000 // RFC 6298 allows a maximum of at least 60 seconds
)

type estimator struct {
	srtt, rttvar float64
	started      bool
}

func (e *estimator) sample(r float64) float64 {
	if !e.started { // first measurement (section 2.2)
		e.srtt, e.rttvar, e.started = r, r/2, true
	} else { // later measurements (section 2.3): RTTVAR first, using the old SRTT
		e.rttvar = (1-beta)*e.rttvar + beta*math.Abs(e.srtt-r)
		e.srtt = (1-alpha)*e.srtt + alpha*r
	}
	return e.rto()
}

func (e *estimator) rto() float64 { return e.srtt + math.Max(g, k*e.rttvar) }

func main() {
	var e estimator
	expected := []float64{300.0, 272.5, 240.938, 429.883, 376.460}
	for i, r := range []float64{100, 120, 90, 300, 100} {
		rto := e.sample(r)
		fmt.Printf("rtt %3.0f ms -> srtt %7.3f  rttvar %6.3f  rto %7.3f\n", r, e.srtt, e.rttvar, rto)
		if math.Abs(rto-expected[i]) > 0.001 {
			log.Fatalf("rtt %v: %v != %v", r, rto, expected[i])
		}
	}
	rto := e.rto()
	var waits []float64
	for i := 0; i < 3; i++ { // each timeout doubles the RTO (section 5.5)
		rto = math.Min(rto*2, maxRTO)
		waits = append(waits, rto)
	}
	fmt.Printf("after 3 timeouts: %.1f ms, %.1f ms, %.1f ms\n", waits[0], waits[1], waits[2])
	if math.Abs(waits[2]-376.460*8) > 0.01 {
		log.Fatal("back-off is wrong")
	}
	fmt.Println("ok")
}
