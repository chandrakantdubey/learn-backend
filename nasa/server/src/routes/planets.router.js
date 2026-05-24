import e from "express";
import { getAllPlanets } from "../controllers/planets.conrtoller.js";

export const planetsRouter = e.Router();

planetsRouter.get("/planets", getAllPlanets);
