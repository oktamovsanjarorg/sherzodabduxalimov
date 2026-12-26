import { Global, Module } from "@nestjs/common";
import { ChatInboxService } from "./chat-inbox.service";
import { ChatController } from "./chat.controller";
import { ChatService } from "./chat.service";

@Global()
@Module({ controllers: [ChatController], providers: [ChatService, ChatInboxService], exports: [ChatService, ChatInboxService] })
export class ChatModule {}
