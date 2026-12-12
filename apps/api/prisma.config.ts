import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.DATABASE_URL ?? "postgresql://magicalmails:magicalmails_dev@localhost:5433/magicalmails",
  },
});
