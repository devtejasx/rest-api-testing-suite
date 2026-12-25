import os from "node:os";
import path from "node:path";

// Runs before the app reads its config. Lets the tests start real Newman runs
// without a backend/.env file, and keeps their reports out of the repo.
process.env.POSTMAN_COLLECTION_PATH = "../postman/REST-API-Testing.postman_collection.json";
process.env.POSTMAN_ENV_PATH = "../postman/REST-API-Testing.postman_environment.json";
process.env.REPORTS_DIR = path.join(os.tmpdir(), "rats-test-reports");
