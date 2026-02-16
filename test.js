console.log("first");

setTimeout(() => {
  console.log("second");
});

setImmediate(() => {
  console.log("third");
});

process.nextTick(() => {
  console.log("fourth");
});

for (let i = 0; i < 10000000000; i++) {}
console.log("fifth");
