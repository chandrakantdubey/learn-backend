import express from "express";
import genreRouter from "./routes/genre.js";

// create app
const app = express();

app.use("/api/genres", genreRouter);
