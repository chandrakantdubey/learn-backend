export const launches = new Map();

const launch1 = {
  flightNumber: 1,
  mission: "Kepler Exploration V",
  rocket: "Bundis",
  launchDate: new Date("April 15 2024"),
  target: "Kepler-442 b",
  customers: ["ZTM", "NASA"],
  upcoming: false,
  success: false,
};

const launch2 = {
  flightNumber: 2,
  mission: "Kepler Exploration V",
  rocket: "Bundis",
  launchDate: new Date("April 15 2025"),
  target: "Kepler-442 b",
  customers: ["ZTM", "NASA"],
  upcoming: false,
  success: true,
};

const launch3 = {
  flightNumber: 3,
  mission: "Kepler Exploration V",
  rocket: "Bundis",
  launchDate: new Date("April 15 2026"),
  target: "Kepler-442 b",
  customers: ["ZTM", "NASA"],
  upcoming: true,
  success: true,
};

const launch4 = {
  flightNumber: 4,
  mission: "Kepler Exploration V",
  rocket: "Bundis",
  launchDate: new Date("April 15 2027"),
  target: "Kepler-442 b",
  customers: ["ZTM", "NASA"],
  upcoming: true,
  success: true,
};

launches.set(launch1.flightNumber, launch1);
launches.set(launch2.flightNumber, launch2);
launches.set(launch3.flightNumber, launch3);
launches.set(launch4.flightNumber, launch4);

export const deleteLaunchItem = (id) => {
  const launchId = Number(id);
  const launch = launches.get(launchId);
  if (launch) {
    launch.upcoming = false;
    launch.success = false;
    launches.set(launchId, launch);
    return launch;
  }
  return null;
};

export const createLaunchItem = (data) => {
  launches.set(data.flightNumber, data);
};
