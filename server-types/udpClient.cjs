const dgram = require("dgram");
const readline = require("readline");

const client = dgram.createSocket("udp4");
const PORT = 41234;
const HOST = "localhost";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

client.on("message", (msg, rinfo) => {
  console.log(`Received message from server: ${msg}`);
  promptUser();
});

function sendMessage(message) {
  client.send(Buffer.from(message), PORT, HOST, (err) => {
    if (err) {
      console.error("Failed to send message");
    } else {
      console.log("Message sent to server");
    }
    promptUser();
  });
}

function promptUser() {
  rl.question('Enter a message (or "exit" to quit): ', (input) => {
    if (input.toLowerCase() === "exit") {
      rl.close();
      client.close();
    } else {
      sendMessage(input);
    }
  });
}

promptUser();
