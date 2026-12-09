import { Global, Module } from "@nestjs/common";
import { ParentsController } from "./parents.controller";
import { ChildViewService } from "./child-view.service";
import { ParentsService } from "./parents.service";

@Global()
@Module({ controllers: [ParentsController], providers: [ParentsService, ChildViewService], exports: [ParentsService] })
export class ParentsModule {}
