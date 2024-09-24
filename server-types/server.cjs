const http = require("http");

const server = http.Server();
server.listen(8080);
console.log("server listening");

server.on("request", (req, res) => {
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end("<h1>Hello Boy</h1>");
  } else if (req.method === "POST" && req.url === "/") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(`<h1>Hello ${JSON.parse(body).name}</h1>`);
    });
  } else {
    res.writeHead(404);
    res.write("404 Not Found");
    res.end();
  }
});
