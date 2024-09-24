const dgram = require("dgram");
const readline = require("readline");

const server = dgram.createSocket("udp4");
const PORT = 41234;

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

server.on("error", (err) => {
  console.log(`Server error:\n${err.stack}`);
  server.close();
});

server.on("message", (msg, rinfo) => {
  console.log(`Received message from ${rinfo.address}:${rinfo.port}: ${msg}`);
  promptUser(rinfo);
});

server.on("listening", () => {
  const address = server.address();
  console.log(`Server listening on ${address.address}:${address.port}`);
  promptUser();
});

function sendMessage(message, port, address) {
  server.send(message, port, address, (err) => {
    if (err) console.error("Failed to send message");
    else console.log(`Sent message: ${message}`);
    promptUser({ port, address });
  });
}

function promptUser(rinfo) {
  rl.question('Enter a message (or "exit" to quit): ', (input) => {
    if (input.toLowerCase() === "exit") {
      rl.close();
      server.close();
    } else if (rinfo) {
      sendMessage(input, rinfo.port, rinfo.address);
    } else {
      console.log("No client connected yet. Waiting for incoming message...");
      promptUser();
    }
  });
}

server.bind(PORT);
