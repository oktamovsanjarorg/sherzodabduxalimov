import { Global, Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module";
import { StudentContactsController, StudentNameController, StudentsController, StudentsInternalController } from "./students.controller";
import { StudentContactsService } from "./student-contacts.service";
import { StudentInfoService } from "./student-info.service";
import { StudentReviewBulkService } from "./student-review-bulk.service";
import { StudentsService } from "./students.service";

@Global()
@Module({
  imports: [UsersModule],
  controllers: [StudentsController, StudentContactsController, StudentNameController, StudentsInternalController],
  providers: [StudentsService, StudentReviewBulkService, StudentInfoService, StudentContactsService],
  exports: [StudentsService],
})
export class StudentsModule {}
