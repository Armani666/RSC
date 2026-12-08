import "dotenv/config";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || !new URL(testUrl).pathname.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL debe apuntar a una base de pruebas terminada en _test.");
}
process.env.DATABASE_URL = testUrl;
