import { Module } from "@nestjs/common";
import { AdminBillingController, AdminOfflineBillingController, BillingController } from "./billing.controller";
import { BillingService } from "./billing.service";
import { ChatReceiptController } from "./chat-receipt.controller";
import { ChatReceiptService } from "./chat-receipt.service";
import { PaymentCancelService } from "./payment-cancel.service";
import { FollowUpController } from "./follow-up.controller";
import { StudentFinishService } from "./finish.service";
import { GroupReceiptService } from "./group-receipt.service";
import { OfflineMarkService } from "./offline-mark.service";
import { OfflineRestService } from "./offline-rest.service";
import { OfflineBillingService } from "./offline.service";
import { OfflineReminderService } from "./offline-reminder.service";

@Module({
  controllers: [BillingController, AdminBillingController, AdminOfflineBillingController, ChatReceiptController, FollowUpController],
  providers: [
    PaymentCancelService,
    BillingService,
    ChatReceiptService,
    GroupReceiptService,
    OfflineBillingService,
    OfflineMarkService,
    OfflineRestService,
    OfflineReminderService,
    StudentFinishService,
  ],
  exports: [BillingService],
})
export class BillingModule {}
