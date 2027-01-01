import math


def littles_law(arrival_rate, time_in_system):
    return arrival_rate * time_in_system


def pool_size(requests_per_second, seconds_per_request, headroom=0):
    needed = round(requests_per_second * seconds_per_request * (1 + headroom), 9)
    return math.ceil(needed)


def mm1(arrival_rate, service_rate):
    rho = arrival_rate / service_rate
    if arrival_rate >= service_rate:
        return {"utilization": rho, "stable": False}
    w = 1 / (service_rate - arrival_rate)
    return {
        "utilization": rho,
        "stable": True,
        "avg_in_system": rho / (1 - rho),
        "avg_time_in_system": w,
        "avg_wait": w - 1 / service_rate,
    }


def simulate_queue(arrivals, services):
    waits, departures = [], []
    free_at = 0.0
    for arrival, service in zip(arrivals, services):
        start = max(arrival, free_at)
        waits.append(start - arrival)
        free_at = start + service
        departures.append(free_at)
    return {"waits": waits, "departures": departures}
