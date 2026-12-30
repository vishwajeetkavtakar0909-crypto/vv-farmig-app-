import Database from "better-sqlite3";
import path from "path";
import { seedDemoData } from "./demoSeedData.ts";

const dbPath = path.resolve(process.cwd(), "farmlink.db");
const db = new Database(dbPath);

try {
  const result = seedDemoData(db);
  console.log(
    `[DEMO SEED] Seeded ${result.farmers} Pune demo farmers, ${result.marketplaceItems} demo marketplace listings, and ${result.machines} demo machines (real users untouched).`
  );
  console.log(
    "[DEMO SEED] Note: Demo records are shown in the app only when DEMO_MODE=true."
  );
} finally {
  db.close();
}
