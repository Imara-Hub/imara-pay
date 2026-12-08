-- CreateEnum
CREATE TYPE "QrLoginStatus" AS ENUM ('PENDING', 'APPROVED', 'DENIED', 'USED');

-- CreateTable
CREATE TABLE "AdminQrLogin" (
    "id" TEXT NOT NULL,
    "pollHash" TEXT NOT NULL,
    "scanHash" TEXT NOT NULL,
    "matchNumber" INTEGER NOT NULL,
    "status" "QrLoginStatus" NOT NULL DEFAULT 'PENDING',
    "adminId" TEXT,
    "ip" TEXT,
    "userAgent" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminQrLogin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdminQrLogin_pollHash_key" ON "AdminQrLogin"("pollHash");

-- CreateIndex
CREATE UNIQUE INDEX "AdminQrLogin_scanHash_key" ON "AdminQrLogin"("scanHash");

-- CreateIndex
CREATE INDEX "AdminQrLogin_expiresAt_idx" ON "AdminQrLogin"("expiresAt");

-- AddForeignKey
ALTER TABLE "AdminQrLogin" ADD CONSTRAINT "AdminQrLogin_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "AdminUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
