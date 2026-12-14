import { defineConfig } from "drizzle-kit";

// Migrations próprias do plugin, com tabela de controle própria (não divide o cursor com o core nem com outro plugin).
export default defineConfig({
  schema: ["./database/schema/index.ts"],
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
  migrations: { schema: "patrimonio_migrations", table: "__drizzle_migrations" },
});
