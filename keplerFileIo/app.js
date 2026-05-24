import { parse } from "csv-parse";
import fs from "fs";

const planets = [];

function isHabitable(data) {
  return (
    data.koi_disposition === "CONFIRMED" &&
    data.koi_insol < 1.1 &&
    data.koi_insol > 0.3 &&
    data.koi_prad < 1.6 &&
    data.koi_prad > 0.5
  );
}

async function loadPlanets() {
  return new Promise((resolve, reject) => {
    fs.createReadStream("kepler_data.csv")
      .pipe(
        parse({
          comment: "#",
          columns: true,
        }),
      )
      .on("data", (data) => {
        planets.push(data);
      })
      .on("end", () => {
        const confirmedPlanets = planets.filter(isHabitable);
        resolve(confirmedPlanets);
      })
      .on("error", (err) => reject(err));
  });
}
loadPlanets()
  .then((confirmedPlanets) => {
    console.log(
      "Confirmed habitable planets:",
      confirmedPlanets.map((planet) => planet.kepler_name),
    );
  })
  .catch((err) => console.error(err));

// fs.createReadStream(path.join(__dirname, "..", "data", "kepler_data.csv"))
//   .pipe(
//     parse({
//       comment: "#",
//       columns: true,
//     }),
//   )
//   .on("data", (data) => {
//     if (isHabitable(data)) {
//       planets.push(data);
//     }
//   })
//   .on("end", () => {
//     return planets;
//   })
//   .on("error", () => console.log(error));
