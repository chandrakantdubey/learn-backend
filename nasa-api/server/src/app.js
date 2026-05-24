import e from "express";
import { planetsRouter } from "./routes/planets.routes.js";
import cors from "cors";
import path from "node:path";
import { __dirname } from "./utils/paths.js";
import morgan from "morgan";
import { createStream } from "rotating-file-stream";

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
app.use("/planets", planetsRouter);

app.get("/health", (req, res) => {
  return res.json("Healthy!");
});

// React SPA fallback
app.get((req, res) => {
  return res.sendFile(path.join(__dirname, "..", "..", "public", "index.html"));
});

export default app;
