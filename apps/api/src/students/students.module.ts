import { Global, Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module";
import { StudentNameController, StudentsController, StudentsInternalController } from "./students.controller";
import { StudentInfoService } from "./student-info.service";
import { StudentsService } from "./students.service";

@Global()
@Module({
  imports: [UsersModule],
  controllers: [StudentsController, StudentNameController, StudentsInternalController],
  providers: [StudentsService, StudentInfoService],
  exports: [StudentsService],
})
export class StudentsModule {}
