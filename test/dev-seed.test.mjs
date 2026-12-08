import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { after, test } from "node:test";

const filename = `development-seed-${randomUUID()}.db`;
const databasePath = path.join(process.cwd(), "data", filename);
mkdirSync(path.dirname(databasePath), { recursive: true });

process.env.DATABASE_FILENAME = filename;
process.env.NODE_ENV = "development";
process.env.SEED_DEMO_DATA = "true";

let db;
after(() => {
  if (db) db.close();
  for (const suffix of ["", "-wal", "-shm"]) {
    const file = `${databasePath}${suffix}`;
    if (existsSync(file)) unlinkSync(file);
  }
});

const databaseModule = await import("../lib/db.ts");
db = databaseModule.db;
const { seedDevelopmentDatabase } = await import("../lib/dev-seed.ts");

test("development seeding adds three PIN-free staff with a month of local sample data", () => {
  const employees = db
    .prepare("SELECT name FROM employees ORDER BY name")
    .all()
    .map((employee) => employee.name);
  assert.deepEqual(employees, [
    "테스트 직원 1",
    "테스트 직원 2",
    "테스트 직원 3",
  ]);
  assert.equal(
    db.prepare("PRAGMA table_info(employees)").all().some((column) => column.name === "pin_hash"),
    false,
  );
  assert.ok(
    db.prepare("SELECT COUNT(*) AS count FROM attendance_records").get().count >= 30,
  );
  assert.equal(
    db.prepare("SELECT COUNT(*) AS count FROM schedule_entries").get().count,
    0,
  );
  assert.equal(
    db
      .prepare("SELECT COUNT(*) AS count FROM attendance_records WHERE created_at != updated_at")
      .get().count,
    0,
  );
});

test("development demo data is seeded only once", () => {
  const before = db
    .prepare("SELECT COUNT(*) AS count FROM attendance_records")
    .get().count;
  seedDevelopmentDatabase(db);
  const after = db
    .prepare("SELECT COUNT(*) AS count FROM attendance_records")
    .get().count;
  assert.equal(after, before);
});
