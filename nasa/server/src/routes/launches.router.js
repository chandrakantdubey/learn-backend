import e from "express";
import {
  createLaunch,
  deleteLaunch,
  getAllLaunches,
} from "../controllers/launches.controller.js";

export const launchesRouter = e.Router();

launchesRouter.get("/launches", getAllLaunches);
launchesRouter.post("/launches", createLaunch);
launchesRouter.delete("/launches", deleteLaunch);
