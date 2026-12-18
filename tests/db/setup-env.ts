import "../../db/load-env";

// db/client.ts connects to DATABASE_URL; point it at the test database.
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
