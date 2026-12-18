// Scripts (seed, migrate, drizzle-kit) read the same files as Next.js: .env.local, then .env.
import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });
