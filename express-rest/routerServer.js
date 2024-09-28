// client - server architecture
// communincation through http protocol
// REST:representational state transfer
// CRUD: create, read update delete data
// read: get, create: post, update: put, delete: delete

import express from "express";
import path from "path";
import fs from "fs";

import dotenv from "dotenv";
dotenv.config();

const __dirname = path.resolve();
const app = express();

// setting static files
app.use(express.static(path.join(__dirname, "express-rest/public")));

// parse application/json
app.use(express.json());

//parse application/x-www-form-urlencoded
app.use(express.urlencoded({ extended: true }));

// setting view engine
app.set("view engine", "ejs");
app.set("views", `${__dirname}/express-rest/views/routerServer`);

// Templating router
const templateRouter = express.Router();
app.use("/", templateRouter);

templateRouter.get("/", (req, res) => {
  res.render("index", { title: "Home Page" });
});

templateRouter.get("/about", (req, res) => {
  res.render("about", { title: "About Page" });
});

// router for api
const apiRouter = express.Router();
app.use("/api", apiRouter);

apiRouter.get("/user", (req, res) => {
  console.log(req.query);
  console.log(req.params);
  res.json({ message: "Hello from API" });
});

apiRouter.post("/user", (req, res) => {
  res.json({ message: "User created" });
});

// starting server
const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
