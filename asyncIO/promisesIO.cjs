const https = require("https");

function fetchData(url) {
  // building promise
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let body = "";
        res.on("data", (chunk) => {
          body += chunk;
        });
        res.on("end", () => {
          resolve(body);
        });
        res.on("error", (err) => {
          reject(err);
        });
      })
      .on("error", (err) => {
        reject(err);
      });
  });
}

const url = "https://jsonplaceholder.typicode.com/users/1";

// consuming promise
fetchData(url)
  .then((user) => {
    console.log("User:", user);
  })
  .catch((err) => {
    console.error("Error fetching user:", err);
  });
