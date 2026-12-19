import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module";
import { ViewAsController } from "./viewas.controller";
import { ViewAsService } from "./viewas.service";

@Module({ imports: [UsersModule], controllers: [ViewAsController], providers: [ViewAsService] })
export class ViewAsModule {}
