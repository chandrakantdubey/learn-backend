const http = require("http");

const options = {
  hostname: "www.google.com",
  port: 80,
  path: "/",
  method: "GET",
};
let responseBody = "";

// using events
//
// const req = http.get(options);
// req.on("response", (res) => {
//   console.log(`Status Code: ${res.statusCode}`);
//   console.log("Response Headers:");
//   for (const [key, value] of Object.entries(res.headers)) {
//     console.log(`${key}: ${value}`);
//   }

//   res.on("data", (chunk) => {
//     responseBody += chunk;
//   });

//   res.on("end", () => {
//     console.log("Response body preview:");
//     console.log(responseBody.slice(0, 50) + "...");
//   });
// })

// const req = http.request(options);
// req.on("response", (res) => {
//   console.log(`Status Code: ${res.statusCode}`);
//   console.log("Response Headers:");
//   for (const [key, value] of Object.entries(res.headers)) {
//     console.log(`${key}: ${value}`);
//   }

//   res.on("data", (chunk) => {
//     responseBody += chunk;
//   });

//   res.on("end", () => {
//     console.log("Response body preview:");
//     console.log(responseBody.slice(0, 50) + "...");
//   });
// });

// using callbacks

const req = http.request(options, (res) => {
  console.log(`Status Code: ${res.statusCode}`);
  console.log("Response Headers:");
  for (const [key, value] of Object.entries(res.headers)) {
    console.log(`${key}: ${value}`);
  }

  let data = "";
  res.on("data", (chunk) => {
    data += chunk;
  });

  res.on("end", () => {
    console.log("Response body preview:");
    console.log(data.slice(0, 50) + "...");
  });
});

req.on("error", (err) => {
  console.error(err);
});
req.end();
