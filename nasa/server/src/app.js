import e from "express";
import cors from "cors";
import path from "node:path";
import { __dirname } from "./utils/paths.js";
import morgan from "morgan";
import { createStream } from "rotating-file-stream";
import { planetsRouter } from "./routes/planets.router.js";
import { launchesRouter } from "./routes/launches.router.js";

const app = e();

// middleware
app.use(
  morgan("tiny", {
    stream: createStream("access.log", {
      interval: "1d",
      path: path.join(__dirname, "..", "..", "log"),
    }),
  }),
);

app.use(cors({ origin: "http://localhost:3000" }));
app.use(e.json());

// serve React build
app.use(e.static(path.join(__dirname, "..", "..", "public")));

// API routes
app.use(planetsRouter);
app.use(launchesRouter);

// React SPA fallback
app.use((req, res) => {
  return res.sendFile(path.join(__dirname, "..", "..", "public", "index.html"));
});

export default app;
