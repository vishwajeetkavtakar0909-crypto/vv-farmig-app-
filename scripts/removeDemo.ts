import Database from "better-sqlite3";
import path from "path";
import { removeDemoData } from "./demoSeedData.ts";

const dbPath = path.resolve(process.cwd(), "farmlink.db");
const db = new Database(dbPath);

try {
  const beforeUsers = (
    db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number }
  ).count;

  const result = removeDemoData(db);

  const afterUsers = (
    db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number }
  ).count;

  console.log(
    `[DEMO REMOVE] Removed ${result.farmersRemoved} demo farmers, ${result.marketplaceRemoved} demo marketplace listings, and ${result.machinesRemoved} demo machines.`
  );
  console.log(
    `[DEMO REMOVE] Real user accounts untouched (${beforeUsers} before -> ${afterUsers} after).`
  );
} finally {
  db.close();
}
