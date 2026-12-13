import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  seedDatabase,
  SYNTHETIC_MATERIALS,
  SYNTHETIC_WORKSHOPS,
} from "../src/lib/seed-data";

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to run prisma/seed.ts");
  }

  const pool = new Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    await seedDatabase(prisma);
    console.log(
      `Seeded ${SYNTHETIC_WORKSHOPS.length} synthetic workshops, ${SYNTHETIC_MATERIALS.length} synthetic materials, and demo order ORD-DEMO-2026-001.`
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Failed to seed database:", err);
  process.exit(1);
});
