const httpModule = require("http");

// this is a event emitter
const server = httpModule.createServer((req, res) => {
  if (req.url === "/") {
    console.log("Hello world!");
    res.write("hello there boy!!");
    res.end();
  }
});

// listening to the event
server.on("connection", (socket) => {
  console.log("connection established");
});

server.listen(3000, () => {
  console.log("listening on port 3000");
});
