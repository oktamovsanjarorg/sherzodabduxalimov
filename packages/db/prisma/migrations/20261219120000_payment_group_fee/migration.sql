-- F-02: guruh o'quvchisi ilovadan oylik to'lov cheki yuboradi
ALTER TABLE "Payment" ADD COLUMN "isGroupFee" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Payment" ADD COLUMN "offlineMonth" TEXT;
