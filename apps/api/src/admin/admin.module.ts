import { Module } from "@nestjs/common";
import { AdminContentController } from "./admin-content.controller";
import { AdminContentService } from "./admin-content.service";
import { AdminTodayController } from "./today/admin-today.controller";
import { GradingClaims } from "./today/grading-claims";
import { GradingController } from "./today/grading.controller";
import { DashboardController } from "./dashboard.controller";
import { PaymentInsightsController } from "./payment-insights.controller";
import { StatsController } from "./stats.controller";
import { EssaysController } from "./essays.controller";
import { EssaysService } from "./essays.service";

@Module({
  controllers: [
    AdminContentController,
    DashboardController,
    AdminTodayController,
    GradingController,
    EssaysController,
    StatsController,
    PaymentInsightsController,
  ],
  providers: [AdminContentService, EssaysService, GradingClaims],
  exports: [AdminContentService],
})
export class AdminModule {}
