import http from "node:http";

http
  .createServer((req, res) => {
    console.log("Route: ", req.headers, req.url);
    res.end("Hello\n");
  })
  .listen(5000);
