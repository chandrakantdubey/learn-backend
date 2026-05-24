import http from "node:http";
import app from "./app.js";
import { loadPlanets } from "./models/planets.model.js";

const PORT = process.env.PORT || 3000;

async function startServer() {
  // load data
  await loadPlanets();

  http.createServer(app).listen(PORT, () => {
    console.log("Server Running: ", `http://localhost:${PORT}`);
  });
}

startServer();
