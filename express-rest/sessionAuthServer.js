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

import session from "express-session";

const __dirname = path.resolve();
const app = express();

// setting up session for authentication
const sessionOptions = {
  secret: process.env.SESSION_SECRET || "fallback-secret-key",
  resave: false, // Whether to save the session data if there were no modifications
  saveUninitialized: true, // Whether to save new but not modified sessions
  cookie: { secure: process.env.NODE_ENV === "production" }, // Set to true in production with HTTPS
};
app.use(session(sessionOptions));

// setting static files
app.use(express.static(path.join(__dirname, "express-rest/public")));

// parse application/json
app.use(express.json());

//parse application/x-www-form-urlencoded
app.use(express.urlencoded({ extended: true }));

// setting view engine
app.set("view engine", "ejs");
app.set("views", `${__dirname}/express-rest/views/session`);

// check if user is logged in
const isAuthenticated = (req, res, next) => {
  if (req.session.user) {
    next();
  } else {
    res.redirect("/login");
  }
};

// login route
app.get("/login", (req, res) => {
  res.render("login", { title: "Login" });
});

app.post("/login", (req, res) => {
  const { username, password } = req.body;
  // read users.json file and find user with matching username and password
  const users = JSON.parse(
    fs.readFileSync(`${__dirname}/express-rest/users.json`, "utf8"),
  );
  const user = users.find(
    (user) => user.username === username && user.password === password,
  );
  if (user) {
    req.session.user = user; // Store user information in session
    res.redirect("/");
  } else {
    res.render("login", { title: "Login", error: "Invalid credentials" });
  }
});

// Logout route
app.get("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.log(err);
    }
    res.redirect("/login");
  });
});

// Templating router
const templateRouter = express.Router();
app.use("/", templateRouter);

templateRouter.get("/", isAuthenticated, (req, res) => {
  res.render("index", { title: "Home Page", user: req.session.user });
});

templateRouter.get("/about", isAuthenticated, (req, res) => {
  res.render("about", { title: "About Page", user: req.session.user });
});

// router for api
const apiRouter = express.Router();
app.use("/api", apiRouter);

apiRouter.get("/user", (req, res) => {
  res.json({ message: "Hello from API" });
});

apiRouter.post("/user", (req, res) => {
  // Handle user creation
  res.json({ message: "User created" });
});

// starting server
const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
