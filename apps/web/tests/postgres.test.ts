import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, assert, beforeAll, describe, expect, it, vi } from 'vitest'
import { database } from '../lib/db'
import { exchangeGrant, hash, issueGrant, revoke, sessionUser } from '../lib/sessions'

const testUrl = process.env.TOPDECK_TEST_DATABASE_URL
const owner = { googleSubject: randomUUID(), email: `${randomUUID()}@example.invalid`, name: 'Test owner' }
const other = { googleSubject: randomUUID(), email: `${randomUUID()}@example.invalid`, name: null }
const verifier = hash('synthetic verifier')
const challenge = hash(verifier)

describe.skipIf(!testUrl)('Topdeck on disposable PostgreSQL', () => {
  let db: ReturnType<typeof database>

  async function newConnection() {
    const user = await db.user.create({ data: owner })
    return db.bankConnection.create({
      data: { userId: user.id, plaidItemId: randomUUID(), encryptedAccessToken: new Uint8Array([1]) },
    })
  }

  beforeAll(() => {
    // Never inherit a developer's Neon database or accept query parameters overriding the host.
    const local = /^postgres(?:ql)?:\/\/(?:[\w.%~-]+(?::[\w.%~-]+)?@)?(?:localhost|127\.0\.0\.1)(?::\d+)?\/topdeck_test$/
    if (!testUrl || !local.test(testUrl)) throw new Error('Requires a local topdeck_test database')
    vi.stubEnv('DATABASE_URL', testUrl)
    vi.stubGlobal('topdeckDb', undefined)
    db = database()
  })

  afterEach(async () => {
    await db.user.deleteMany({ where: { googleSubject: { in: [owner.googleSubject, other.googleSubject] } } })
  })

  afterAll(async () => {
    await db?.$disconnect()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('binds login to the verifier and owner, consumes a grant once and revokes the resulting session', async () => {
    const code = await issueGrant(owner, challenge)
    const stored = await db.loginGrant.findUniqueOrThrow({ where: { codeHash: hash(code) } })
    expect(stored.challenge).toBe(challenge)
    expect(await exchangeGrant(code, hash('wrong verifier'), owner.email)).toBeNull()
    expect(await exchangeGrant(code, verifier, other.email)).toBeNull()

    const redeem = () => exchangeGrant(code, verifier, owner.email)
    const attempts = await Promise.all([redeem(), redeem()])
    expect(attempts.filter(Boolean)).toHaveLength(1)
    const session = attempts[0] ?? attempts[1]
    assert(session)
    expect(await redeem()).toBeNull()
    expect(session.user).toEqual({ email: owner.email, name: owner.name })
    const sessions = await db.extensionSession.findMany({ where: { userId: stored.userId } })
    expect(sessions.map((s) => s.tokenHash)).toEqual([hash(session.token)])
    expect(await sessionUser(session.token, owner.email)).toEqual(session.user)
    expect(await sessionUser(session.token, other.email)).toBeNull()
    await revoke(session.token)
    expect(await sessionUser(session.token, owner.email)).toBeNull()
  })

  it('rejects expired grants and sessions and cleans up expired rows on the next login', async () => {
    const session = await exchangeGrant(await issueGrant(owner, challenge), verifier, owner.email)
    assert(session)
    const code = await issueGrant(owner, challenge)
    const grant = { codeHash: hash(code) }
    const auth = { tokenHash: hash(session.token) }
    const data = { expiresAt: new Date(0) }
    await db.loginGrant.update({ where: grant, data })
    await db.extensionSession.update({ where: auth, data })
    expect(await exchangeGrant(code, verifier, owner.email)).toBeNull()
    expect(await sessionUser(session.token, owner.email)).toBeNull()
    await issueGrant(owner, challenge)
    expect(await db.loginGrant.count({ where: grant })).toBe(0)
    expect(await db.extensionSession.count({ where: auth })).toBe(0)
  })

  it('prevents a changed subject or email from taking over the existing account', async () => {
    await issueGrant(owner, challenge)
    await expect(issueGrant({ ...other, email: owner.email }, challenge)).rejects.toMatchObject({ code: 'P2002' })
    await expect(issueGrant({ ...owner, email: other.email, name: 'Changed' }, challenge))
      .rejects.toThrow('Identity changed')
    expect(await db.user.findUnique({ where: { email: owner.email } })).toMatchObject(owner)
  })

  it('enforces ownership for bank connections and wallet links, including one-to-one mapping', async () => {
    const connection = await newConnection()
    const second = await db.user.create({ data: other })
    const details = { connectionId: connection.id, name: 'Sample', plaidAccountId: 'card' }
    await expect(db.bankAccount.create({ data: { ...details, userId: second.id } }))
      .rejects.toMatchObject({ code: 'P2003' })
    const account = await db.bankAccount.create({ data: { ...details, userId: connection.userId } })
    const mapping = { bankAccountId: account.id, walletAccountId: 'sample', userId: connection.userId }
    await expect(db.walletMapping.create({ data: { ...mapping, userId: second.id } }))
      .rejects.toMatchObject({ code: 'P2003' })
    await db.walletMapping.create({ data: mapping })
    await expect(db.walletMapping.create({ data: { ...mapping, walletAccountId: 'duplicate' } }))
      .rejects.toMatchObject({ code: 'P2002' })

    await db.user.delete({ where: { id: connection.userId } })
    expect(await db.bankAccount.count({ where: { connectionId: connection.id } })).toBe(0)
    expect(await db.walletMapping.count({ where: { userId: connection.userId } })).toBe(0)
  })

  it('permits a late credit for a prior period but rejects credits from a different card', async () => {
    const connection = await newConnection()
    const data = { userId: connection.userId, connectionId: connection.id, name: 'Sample' }
    const first = await db.bankAccount.create({ data: { ...data, plaidAccountId: 'first' } })
    const second = await db.bankAccount.create({ data: { ...data, plaidAccountId: 'second' } })
    const transaction = { bankAccountId: first.id, plaidTransactionId: 'credit' }
    await db.transaction.create({
      data: {
        ...transaction, pending: false, date: new Date('2027-01-02'), amountCents: -500n,
        currency: 'USD', kind: 'STATEMENT_CREDIT',
      },
    })
    const period = { startsOn: new Date('2026-12-01'), benefitId: 'dining' }
    await db.creditPeriod.createMany({
      data: [first, second].map(({ id }) => ({
        ...period, bankAccountId: id, endsOn: new Date('2026-12-31'), limitCents: 1000,
      })),
    })
    const credit = { ...transaction, ...period, amountCents: 500, status: 'POSTED' as const }
    await expect(db.creditEvent.create({ data: { ...credit, bankAccountId: second.id } }))
      .rejects.toMatchObject({ code: 'P2003' })
    await db.creditEvent.create({ data: credit })
    await db.transaction.deleteMany({ where: transaction })
    expect(await db.creditEvent.count({ where: transaction })).toBe(0)
  })
})
