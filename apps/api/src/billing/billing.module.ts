import { Module } from "@nestjs/common";
import { AdminBillingController, AdminOfflineBillingController, BillingController } from "./billing.controller";
import { BillingService } from "./billing.service";
import { StudentFinishService } from "./finish.service";
import { GroupReceiptService } from "./group-receipt.service";
import { OfflineMarkService } from "./offline-mark.service";
import { OfflineRestService } from "./offline-rest.service";
import { OfflineBillingService } from "./offline.service";
import { OfflineReminderService } from "./offline-reminder.service";

@Module({
  controllers: [BillingController, AdminBillingController, AdminOfflineBillingController],
  providers: [BillingService, GroupReceiptService, OfflineBillingService, OfflineMarkService, OfflineRestService, OfflineReminderService, StudentFinishService],
  exports: [BillingService],
})
export class BillingModule {}
