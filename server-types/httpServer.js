import http from "node:http";

const sendJson = (code, res, body) => {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
};

http
  .createServer((req, res) => {
    const method = req.method;
    const url = req.url;
    const urls = url.split("/");
    const urlss = new URL(url, `http://${req.headers.host}`);

    if (urls[1] === "message") {
      return sendJson(200, res, { msg: "New Message!" });
    } else if (urls[0] === "") {
      return sendJson(200, res, { msg: "Hello" });
    }
  })
  .listen(4040, "0.0.0.0", () => {
    console.log("Server running: " + `http://localhost${4040}`);
  });
