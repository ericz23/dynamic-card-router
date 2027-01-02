BEGIN;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TransactionKind" AS ENUM ('PURCHASE', 'REFUND', 'PAYMENT', 'STATEMENT_CREDIT', 'FEE', 'OTHER');

-- CreateEnum
CREATE TYPE "CreditStatus" AS ENUM ('ESTIMATED', 'POSTED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "googleSubject" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginGrant" (
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "challenge" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "LoginGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtensionSession" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ExtensionSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankConnection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "plaidItemId" TEXT NOT NULL,
    "institutionId" TEXT,
    "encryptedAccessToken" BYTEA NOT NULL,
    "syncCursor" TEXT,
    "lastSyncedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "plaidAccountId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mask" VARCHAR(4),

    CONSTRAINT "BankAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WalletMapping" (
    "userId" TEXT NOT NULL,
    "walletAccountId" TEXT NOT NULL,
    "bankAccountId" TEXT NOT NULL,

    CONSTRAINT "WalletMapping_pkey" PRIMARY KEY ("userId","walletAccountId")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "bankAccountId" TEXT NOT NULL,
    "plaidTransactionId" TEXT NOT NULL,
    "pendingTransactionId" TEXT,
    "pending" BOOLEAN NOT NULL,
    "date" DATE NOT NULL,
    "merchant" TEXT,
    "category" TEXT,
    "amountCents" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "kind" "TransactionKind" NOT NULL DEFAULT 'OTHER',

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("bankAccountId","plaidTransactionId")
);

-- CreateTable
CREATE TABLE "CreditPeriod" (
    "bankAccountId" TEXT NOT NULL,
    "benefitId" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "limitCents" INTEGER NOT NULL,

    CONSTRAINT "CreditPeriod_dates_check" CHECK ("endsOn" >= "startsOn"),
    CONSTRAINT "CreditPeriod_limit_check" CHECK ("limitCents" >= 0),
    CONSTRAINT "CreditPeriod_pkey" PRIMARY KEY ("bankAccountId","benefitId","startsOn")
);

-- CreateTable
CREATE TABLE "CreditEvent" (
    "bankAccountId" TEXT NOT NULL,
    "benefitId" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "plaidTransactionId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "status" "CreditStatus" NOT NULL,

    CONSTRAINT "CreditEvent_pkey" PRIMARY KEY ("bankAccountId","benefitId","plaidTransactionId")
);

-- CreateTable
CREATE TABLE "SyncRun" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMPTZ(3),
    "errorCode" TEXT,

    CONSTRAINT "SyncRun_dates_check" CHECK ("finishedAt" IS NULL OR "finishedAt" >= "startedAt"),
    CONSTRAINT "SyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_googleSubject_key" ON "User"("googleSubject");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "LoginGrant_codeHash_key" ON "LoginGrant"("codeHash");

-- CreateIndex
CREATE INDEX "LoginGrant_userId_idx" ON "LoginGrant"("userId");

-- CreateIndex
CREATE INDEX "LoginGrant_expiresAt_idx" ON "LoginGrant"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExtensionSession_tokenHash_key" ON "ExtensionSession"("tokenHash");

-- CreateIndex
CREATE INDEX "ExtensionSession_userId_idx" ON "ExtensionSession"("userId");

-- CreateIndex
CREATE INDEX "ExtensionSession_expiresAt_idx" ON "ExtensionSession"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "BankConnection_plaidItemId_key" ON "BankConnection"("plaidItemId");

-- CreateIndex
CREATE UNIQUE INDEX "BankConnection_userId_id_key" ON "BankConnection"("userId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "BankAccount_userId_id_key" ON "BankAccount"("userId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "BankAccount_connectionId_plaidAccountId_key" ON "BankAccount"("connectionId", "plaidAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "WalletMapping_userId_bankAccountId_key" ON "WalletMapping"("userId", "bankAccountId");

-- CreateIndex
CREATE INDEX "Transaction_bankAccountId_date_idx" ON "Transaction"("bankAccountId", "date");

-- CreateIndex
CREATE INDEX "CreditPeriod_bankAccountId_endsOn_idx" ON "CreditPeriod"("bankAccountId", "endsOn");

-- CreateIndex
CREATE INDEX "CreditEvent_bankAccountId_benefitId_startsOn_idx" ON "CreditEvent"("bankAccountId", "benefitId", "startsOn");

-- CreateIndex
CREATE INDEX "CreditEvent_bankAccountId_plaidTransactionId_idx" ON "CreditEvent"("bankAccountId", "plaidTransactionId");

-- CreateIndex
CREATE INDEX "SyncRun_connectionId_startedAt_idx" ON "SyncRun"("connectionId", "startedAt");

-- AddForeignKey
ALTER TABLE "LoginGrant" ADD CONSTRAINT "LoginGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtensionSession" ADD CONSTRAINT "ExtensionSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankConnection" ADD CONSTRAINT "BankConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankAccount" ADD CONSTRAINT "BankAccount_userId_connectionId_fkey" FOREIGN KEY ("userId", "connectionId") REFERENCES "BankConnection"("userId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletMapping" ADD CONSTRAINT "WalletMapping_userId_bankAccountId_fkey" FOREIGN KEY ("userId", "bankAccountId") REFERENCES "BankAccount"("userId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES "BankAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditPeriod" ADD CONSTRAINT "CreditPeriod_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES "BankAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditEvent" ADD CONSTRAINT "CreditEvent_bankAccountId_benefitId_startsOn_fkey" FOREIGN KEY ("bankAccountId", "benefitId", "startsOn") REFERENCES "CreditPeriod"("bankAccountId", "benefitId", "startsOn") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditEvent" ADD CONSTRAINT "CreditEvent_bankAccountId_plaidTransactionId_fkey" FOREIGN KEY ("bankAccountId", "plaidTransactionId") REFERENCES "Transaction"("bankAccountId", "plaidTransactionId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncRun" ADD CONSTRAINT "SyncRun_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "BankConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
