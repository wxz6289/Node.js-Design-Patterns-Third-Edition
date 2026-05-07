require("./patcher");
const logger = require("./logger");

logger.customMessage();
logger.log(`This is a test message ${logger.count}`);
