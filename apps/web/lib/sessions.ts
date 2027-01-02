import { createHash, randomBytes } from 'node:crypto'
import type { Owner } from './config'
import { database } from './db'

export const hash = (value: string) => createHash('sha256').update(value).digest('base64url')
const random = () => randomBytes(32).toString('base64url')
const publicFields = { email: true, name: true } as const

export async function issueGrant(owner: Owner, challenge: string) {
  const db = database()
  const code = random()
  // A different Google subject can never inherit the same email's User record.
  await db.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { googleSubject: owner.googleSubject },
      create: owner,
      update: { name: owner.name },
    })
    if (user.email !== owner.email) throw new Error('Identity changed')
    await tx.loginGrant.deleteMany({ where: { expiresAt: { lte: new Date() } } })
    await tx.extensionSession.deleteMany({ where: { expiresAt: { lte: new Date() } } })
    await tx.loginGrant.create({
      data: { userId: user.id, challenge, codeHash: hash(code), expiresAt: new Date(Date.now() + 60_000) },
    })
  })
  return code
}

export function exchangeGrant(code: string, verifier: string, ownerEmail: string) {
  return database().$transaction(async (tx) => {
    const where = {
      codeHash: hash(code), challenge: hash(verifier), expiresAt: { gt: new Date() },
      user: { email: ownerEmail },
    }
    const grant = await tx.loginGrant.findFirst({
      where, select: { userId: true, user: { select: publicFields } },
    })
    // The conditional delete is the single winner even with concurrent exchanges.
    if (!grant || (await tx.loginGrant.deleteMany({ where })).count !== 1) return null
    const token = random()
    await tx.extensionSession.create({
      data: {
        userId: grant.userId, tokenHash: hash(token),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    })
    return { token, user: grant.user }
  })
}

export async function sessionUser(token: string, ownerEmail: string) {
  const session = await database().extensionSession.findFirst({
    where: { tokenHash: hash(token), expiresAt: { gt: new Date() }, user: { email: ownerEmail } },
    select: { user: { select: publicFields } },
  })
  return session?.user ?? null
}

export async function revoke(token: string) {
  await database().extensionSession.deleteMany({ where: { tokenHash: hash(token) } })
}
