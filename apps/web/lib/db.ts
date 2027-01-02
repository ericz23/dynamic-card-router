import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client'

// Lazy initialization lets builds run with no secrets or network access to Neon.
const cache = globalThis as typeof globalThis & { topdeckDb?: PrismaClient }

export function database() {
  if (!process.env.DATABASE_URL) throw new Error('Database not configured')
  return cache.topdeckDb ??= new PrismaClient({
    adapter: new PrismaPg({
      connectionString: process.env.DATABASE_URL,
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 6000,
    }),
  })
}
