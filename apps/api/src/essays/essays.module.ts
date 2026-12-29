import { Module } from "@nestjs/common";
import { VoiceModule } from "../voice/voice.module";
import { BillingModule } from "../billing/billing.module";
import { AdminEssayLogController, AdminEssaySettingsController, AdminHwEssaysController, EssaysController } from "./essays.controller";
import { AdminEssayBatchController, AdminEssayEntryController } from "./essay-entry.controller";
import { EssayBatchService } from "./essay-batch.service";
import { EssayEntryService } from "./essay-entry.service";
import { EssayStatsService } from "./essay-stats.service";
import { EssaysService } from "./essays.service";

@Module({
  imports: [BillingModule, VoiceModule],
  controllers: [
    EssaysController,
    AdminHwEssaysController,
    AdminEssaySettingsController,
    AdminEssayLogController,
    AdminEssayEntryController,
    AdminEssayBatchController,
  ],
  providers: [EssaysService, EssayStatsService, EssayEntryService, EssayBatchService],
  exports: [EssaysService],
})
export class EssaysModule {}
