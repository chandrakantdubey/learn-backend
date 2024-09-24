function fetchData(url, callback) {
  const https = require("https");
  const req = https.get(url, (res) => {
    let body = "";
    res.on("data", (chunk) => {
      body += chunk;
    });
    res.on("end", () => {
      callback(null, body);
    });
  });
  req.on("error", (err) => {
    console.error(err);
    callback(err);
  });
  req.end();
}

const url = "https://jsonplaceholder.typicode.com/users/1";

fetchData(url, (err, user) => {
  if (err) {
    console.error("Error fetching user:", err);
    return;
  }
  console.log("User:", user);
});
