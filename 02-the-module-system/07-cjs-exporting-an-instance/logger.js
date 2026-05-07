class Logger {
  constructor(name) {
    this.count = 0;
    this.name = name;
  }

  log(message, ...args) {
    this.count++;
    console.log("[" + this.name + "] " + message);
    console.log(...args);
  }
}

module.exports = new Logger("DEFAULT");
