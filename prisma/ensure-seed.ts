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
    throw new Error("DATABASE_URL is required to run prisma/ensure-seed.ts");
  }

  const pool = new Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const workshopCount = await prisma.workshop.count();
    if (workshopCount > 0) {
      console.log(
        `Database already initialized (${workshopCount} workshops); skipping initial seed.`
      );
      return;
    }

    await seedDatabase(prisma);
    console.log(
      `Initialized empty database with ${SYNTHETIC_WORKSHOPS.length} workshops, ${SYNTHETIC_MATERIALS.length} materials, and ORD-DEMO-2026-001.`
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Failed to initialize database seed:", err);
  process.exit(1);
});
