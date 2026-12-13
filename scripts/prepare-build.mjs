import { execSync } from "node:child_process";

function run(command) {
  execSync(command, { stdio: "inherit" });
}

run("npm exec -- prisma generate");

// Sync schema and seed synthetic demo records once on Vercel deployments when DATABASE_URL is configured.
if (process.env.VERCEL && process.env.DATABASE_URL) {
  run("npm exec -- prisma db push");
  run("npm exec -- tsx prisma/ensure-seed.ts");
}
