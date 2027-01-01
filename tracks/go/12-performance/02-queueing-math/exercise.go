package lesson

type MM1Result struct {
	Utilization     float64
	Stable          bool
	AvgInSystem     float64
	AvgTimeInSystem float64
	AvgWait         float64
}

func LittlesLaw(arrivalRate, timeInSystem float64) float64 { panic("TODO: LittlesLaw") }

func PoolSize(requestsPerSecond, secondsPerRequest, headroom float64) int { panic("TODO: PoolSize") }

func MM1(arrivalRate, serviceRate float64) MM1Result { panic("TODO: MM1") }

func SimulateQueue(arrivals, services []float64) ([]float64, []float64) {
	panic("TODO: SimulateQueue")
}
