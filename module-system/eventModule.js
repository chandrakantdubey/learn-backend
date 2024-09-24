// importing the class: pascalcase
const EventEmitter = require("events");

// creating an emitter
const emitter = new EventEmitter();

// register a listener: should be before the emitter
emitter.on("messageLogged", (arg) => {
  console.log("Listener called.", " the arguments: ", arg);
});

// emitting a event: emitter.emit(eventName);
emitter.emit("messageLogged");

// emitter: sending data
emitter.emit("messageLogged", { id: 1 });

// extending the eventEmitter: class with functionality to raise event
class Logger extends EventEmitter {
  log(message) {
    // raise an event
    this.emit("messageLogged", { id: 2 });

    console.log(message);
  }
}

const logger = new Logger();

// listening to the event: on the instance of the extend EventEmitter class
logger.on("messageLogged", (arg) => {
  console.log("Listener called.", " the arguments: ", arg);
});

logger.log("hello from logger class");
