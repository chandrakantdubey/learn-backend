const fs = require("fs");

// all the operations are sync or async
// all sync take in callback: get err and data
const files = fs.readdirSync("./");
console.log("sync: ", files);
fs.readdir("./", (err, files) => {
  console.log("async ", files);
});
fs.readFile("./file.txt", "utf8", (err, data) => {
  console.log(data);
});
