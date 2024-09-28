import express from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";

dotenv.config();
const app = express();
const __dirname = path.resolve();
const secretKey = process.env.JWT_SECRET || "your-secret-key";

// app wide middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "express-rest/public")));

app.set("view engine", "ejs");
app.set("views", `${__dirname}/express-rest/views/jwt`);

// check if user is logged in
const isAuthenticated = (req, res, next) => {
  const query = req.query;
  const queryToken = query.token;
  const token = req.headers.authorization?.split(" ")[1] || queryToken;
  if (!token) {
    return res.redirect("/login");
  }

  jwt.verify(token, secretKey, (err, decoded) => {
    if (err) {
      return res.redirect("/login");
    }
    req.user = decoded;
    next();
  });
};

app.get("/login", (req, res) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (token) {
    jwt.verify(token, secretKey, (err, decoded) => {
      if (!err) {
        return res.redirect("/");
      }
    });
  }
  res.render("login", { title: "Login" });
});

app.post("/login", (req, res) => {
  const { username, password } = req.body;
  const users = JSON.parse(
    fs.readFileSync(`${__dirname}/express-rest/users.json`, "utf8"),
  );
  const user = users.find(
    (user) => user.username === username && user.password === password,
  );

  if (user) {
    const token = jwt.sign({ username }, secretKey, { expiresIn: "1h" });
    res.json({ success: true, token, redirect: "/" });
  } else {
    res.status(401).json({ error: "Invalid credentials" });
  }
});

app.get("/logout", (req, res) => {
  res.json({ message: "Logout successful" });
});

// Templating router
const templateRouter = express.Router();
app.use("/", templateRouter);

templateRouter.get("/", isAuthenticated, (req, res) => {
  res.render("index", { title: "Home Page", user: req.user });
});

templateRouter.get("/about", isAuthenticated, (req, res) => {
  res.render("about", { title: "About Page", user: req.user });
});

// running the server
const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
