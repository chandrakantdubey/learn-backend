import EventEmitter from "events";

class ChatRoom extends EventEmitter {
  constructor() {
    super();
    this.users = new Set();
  }

  joinChat(user) {
    if (this.users.has(user)) {
      return "User Already exists";
    }
    this.emit("joined", user);
    this.users.add(user);
  }
  sendMessage(user, msg) {
    if (this.users.has(user)) {
      this.emit("messageSent", user, msg);
    }
    return "User does not exist";
  }
  leaveRoom(user) {
    this.emit("left", user);
    this.users.delete(user);
  }
}

const chatRoom = new ChatRoom();

chatRoom.on("joined", (user) => {
  console.log(`${user} joined chat.`);
});
chatRoom.on("messageSent", (user, msg) => {
  console.log(`${user}: ${msg}`);
});
chatRoom.on("left", (user) => {
  console.log(`${user}, left the room.`);
});

chatRoom.joinChat("Alex");
chatRoom.joinChat("Alice");

chatRoom.sendMessage("Alice", "Hi Alex!");
chatRoom.sendMessage("Alex", "Hi Alice");

chatRoom.leaveRoom("Alex");
