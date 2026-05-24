import { parse } from "csv-parse";
import fs from "fs";
import path from "path";
import { __dirname } from "../utils/paths.js";

export const planets = [];

function isHabitable(data) {
  return (
    data.koi_disposition === "CONFIRMED" &&
    data.koi_insol < 1.1 &&
    data.koi_insol > 0.3 &&
    data.koi_prad < 1.6 &&
    data.koi_prad > 0.5
  );
}

export function loadPlanets() {
  return new Promise((resolve, reject) => {
    fs.createReadStream(path.join(__dirname, "..", "data", "kepler_data.csv"))
      .pipe(
        parse({
          comment: "#",
          columns: true,
        }),
      )
      .on("data", (data) => {
        if (isHabitable(data)) {
          planets.push(data);
        }
      })
      .on("end", () => {
        console.log("Planets data loaded successfully.");
        resolve();
      })
      .on("error", (error) => reject(error));
  });
}
