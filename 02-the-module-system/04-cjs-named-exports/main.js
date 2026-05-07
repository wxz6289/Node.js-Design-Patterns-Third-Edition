const logger = require("./logger");

logger.info("This is an informational message");
logger.verbose("This is a verbose message");

const logger2 = require("./logger");

console.log(logger2.info === logger.info);
console.log(logger == logger2);
