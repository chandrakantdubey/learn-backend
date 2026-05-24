import e from "express";
import { getAllLaunches } from "../controllers/launches.controller.js";

export const launchesRouter = e.Router();

launchesRouter.get("/launches", getAllLaunches);
