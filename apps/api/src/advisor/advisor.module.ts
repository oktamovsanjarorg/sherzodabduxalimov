import { Module } from "@nestjs/common";
import { AdvisorController } from "./advisor.controller";
import { StudentSummaryService } from "./summary/student-summary.service";

@Module({ controllers: [AdvisorController], providers: [StudentSummaryService] })
export class AdvisorModule {}
