import { Global, Module } from "@nestjs/common";
import { NotifyService } from "./notify.service";
import { StaffNoticeService } from "./staff-notice.service";

@Global()
@Module({ providers: [NotifyService, StaffNoticeService], exports: [NotifyService, StaffNoticeService] })
export class NotifyModule {}
