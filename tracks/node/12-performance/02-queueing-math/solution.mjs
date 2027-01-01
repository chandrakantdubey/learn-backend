export function littlesLaw({ arrivalRate, timeInSystem }) {
  return arrivalRate * timeInSystem;
}

export function poolSize({ requestsPerSecond, secondsPerRequest, headroom = 0 }) {
  // Round before ceil so 0.1 * 30 style float noise does not add a slot.
  const needed = Math.round(requestsPerSecond * secondsPerRequest * (1 + headroom) * 1e9) / 1e9;
  return Math.ceil(needed);
}

export function mm1({ arrivalRate, serviceRate }) {
  const utilization = arrivalRate / serviceRate;
  if (arrivalRate >= serviceRate) return { utilization, stable: false };
  const avgTimeInSystem = 1 / (serviceRate - arrivalRate);
  return {
    utilization,
    stable: true,
    avgInSystem: utilization / (1 - utilization),
    avgTimeInSystem,
    avgWait: avgTimeInSystem - 1 / serviceRate,
  };
}

export function simulateQueue({ arrivals, services }) {
  const waits = [];
  const departures = [];
  let free = 0;
  arrivals.forEach((arrival, i) => {
    const start = Math.max(arrival, free);
    waits.push(start - arrival);
    free = start + services[i];
    departures.push(free);
  });
  return { waits, departures };
}
