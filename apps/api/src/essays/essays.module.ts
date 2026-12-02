import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { AdminEssayLogController, AdminEssaySettingsController, AdminHwEssaysController, EssaysController } from "./essays.controller";
import { AdminEssayEntryController } from "./essay-entry.controller";
import { EssayEntryService } from "./essay-entry.service";
import { EssayStatsService } from "./essay-stats.service";
import { EssaysService } from "./essays.service";

@Module({
  imports: [BillingModule],
  controllers: [EssaysController, AdminHwEssaysController, AdminEssaySettingsController, AdminEssayLogController, AdminEssayEntryController],
  providers: [EssaysService, EssayStatsService, EssayEntryService],
})
export class EssaysModule {}
