const net = require("net");

const server = net.createServer();
server.listen(8080);
console.log("server listening");

server.on("connection", (socket) => {
  socket.on("data", (data) => {
    console.log(data.toString());
  });
});

/*
1. Using telnet:
   First, ensure telnet is installed on your system. Then, open a terminal and type:
   ```
   telnet localhost 8080
   ```
   Once connected, you can type your message and press Enter. The server will receive and log the message.

2. Using netcat (nc):
   Netcat is often pre-installed on Unix-like systems. Use it like this:
   ```
   nc localhost 8080
   ```
   After running this command, you can type your message and press Enter. The server will receive and log the message.

3. Using echo with netcat:
   To send a single message without entering interactive mode:
   ```
   echo "Hello, server!" | nc localhost 8080
   ```

4. Using /dev/tcp (Bash-specific):
   If you're using Bash, you can use the built-in /dev/tcp feature:
   ```
   echo "Hello, server!" > /dev/tcp/localhost/8080
   ```
*/
