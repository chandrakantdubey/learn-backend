// client - server architecture
// communincation through http protocol
// REST:representational state transfer
// CRUD: create, read update delete data
// read: get, create: post, update: put, delete: delete

import express from "express";

const app = express();

app.get("/", (req, res) => {
  res.send("hello");
});

app.post("/api/user", (req, res) => {
  res.send("this is a user");
});

app.get("/api", (req, res) => {
  res.send("this is an api");
});

app.listen(3000);
