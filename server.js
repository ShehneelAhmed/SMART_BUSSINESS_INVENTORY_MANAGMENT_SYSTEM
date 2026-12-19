require("dotenv").config({ quiet: true });

const { getEnv } = require("./src/config/env");
const { getDb, closeDb } = require("./src/config/database");
const createApp = require("./src/app");
const logger = require("./src/utils/logger");

function startServer() {
  const env = getEnv(true);
  getDb();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`SIBMS Backend server running on port ${env.PORT}`, {
      environment: env.NODE_ENV,
      apiPrefix: env.API_PREFIX,
      docs: `http://localhost:${env.PORT}/api/docs`,
    });
  });

  function shutdown(signal) {
    logger.info(`Received ${signal}, shutting down gracefully`);
    server.close(() => {
      closeDb();
      process.exit(0);
    });
  }

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
