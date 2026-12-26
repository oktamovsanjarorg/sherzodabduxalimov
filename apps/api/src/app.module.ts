import { DownloadsModule } from "./downloads/downloads.module";
import { ExportModule } from "./export/export.module";
import { DynamicModule, Global, Module } from "@nestjs/common";
import { AccessModule } from "./access/access.module";
import { AdminModule } from "./admin/admin.module";
import { BillingModule } from "./billing/billing.module";
import { EssaysModule } from "./essays/essays.module";
import { StudentsModule } from "./students/students.module";
import { VoiceModule } from "./voice/voice.module";
import { AbsenceModule } from "./absence/absence.module";
import { AttendanceModule } from "./attendance/attendance.module";
import { NotifyModule } from "./notify/notify.module";
import { ParentsModule } from "./parents/parents.module";
import { ViewAsModule } from "./viewas/viewas.module";
import { AuthModule } from "./auth/auth.module";
import { ContentModule } from "./content/content.module";
import { ENV, type Env } from "./config/env";
import { ClientErrorsController } from "./common/client-errors.controller";
import { HealthController } from "./health/health.controller";
import { MediaModule } from "./media/media.module";
import { PrismaModule } from "./prisma/prisma.module";
import { TrashModule } from "./trash/trash.module";
import { BackupsModule } from "./backups/backups.module";
import { ExternalModule } from "./external/external.module";
import { AdvisorModule } from "./advisor/advisor.module";
import { AnnounceModule } from "./announce/announce.module";
import { GoldModule } from "./gold/gold.module";
import { StaffModule } from "./staff/staff.module";
import { TestsModule } from "./tests/tests.module";
import { ReviewModule } from "./review/review.module";
import { UsersModule } from "./users/users.module";
import { ChatModule } from "./chat/chat.module";
import { FinanceModule } from "./finance/finance.module";
import { TodayModule } from "./today/today.module";
import { GreetingModule } from "./greeting/greeting.module";

@Global()
@Module({})
class EnvModule {
  static forRoot(env: Env): DynamicModule {
    return { module: EnvModule, providers: [{ provide: ENV, useValue: env }], exports: [ENV] };
  }
}

@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [
        EnvModule.forRoot(env),
        PrismaModule,
        TrashModule,
        AccessModule,
        UsersModule,
        AuthModule,
        StaffModule,
        ContentModule,
        TestsModule,
        AdminModule,
        MediaModule,
        NotifyModule,
        ParentsModule,
        ViewAsModule,
        AbsenceModule,
        AttendanceModule,
        BillingModule,
        EssaysModule,
        StudentsModule,
        ReviewModule,
        VoiceModule,
        ExportModule,
        DownloadsModule,
        BackupsModule,
        ExternalModule,
        AdvisorModule,
        AnnounceModule,
        GoldModule,
        ChatModule,
        FinanceModule,
        TodayModule,
        GreetingModule,
      ],
      controllers: [HealthController, ClientErrorsController],
    };
  }
}
