export const launches = new Map();

const launch = {
  flightNumber: 100,
  mission: "Kepler Exploration V",
  rocket: "Bundis",
  launchDate: new Date("April 15 2027"),
  desitination: "Kepler-442 b",
  customer: ["ZTM", "NASA"],
  upcoming: true,
  success: true,
};

launches.set(launch.flightNumber, launch);

// export { launches };
