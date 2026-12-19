// Loads .env / .env.local for CLI scripts (Next.js loads them itself at runtime).
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());
