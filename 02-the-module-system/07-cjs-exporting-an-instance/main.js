const logger = require("./logger");

logger.log("This is an informational message", logger.count);

const customLogger = new logger.constructor("CUSTOM");
customLogger.log("This is an informational message", customLogger.count);
