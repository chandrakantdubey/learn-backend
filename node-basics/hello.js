const fs = require("fs");
const process = require("process");

console.log(process.argv);

const mission = "learn";
if (mission === "learn") {
  console.log("Time to write some Node code!");
} else {
  console.log("Is " + mission + " fun?");
}

const a = 100;

setImmediate(() => console.log("setImmediate"));

Promise.resolve("promise outer").then((res) => {
  Promise.resolve("promise inner").then((res) => console.log(res));
  console.log(res);
});

fs.readFile("./file.txt", "utf-8", () => {
  setTimeout(() => console.log("2nd Timer expired"), 0);
  process.nextTick(() => console.log("2nd process.nextTick"));
  setImmediate(() => console.log("2nd setImmediate"));
  Promise.resolve("promise").then((res) => console.log(res + " added"));
  console.log("File reading CB.");
});

setTimeout(() => console.log("Timer expired"), 0);

process.nextTick(() => {
  process.nextTick(() => console.log("process.nextTick inner"));
  console.log("process.nextTick outer");
});

function printA() {
  console.log("a: ", a);
}
printA();

console.log("end of the file");
