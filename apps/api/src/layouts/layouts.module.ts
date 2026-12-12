import { Module } from "@nestjs/common";
import { AdminLayoutsController, LayoutsController } from "./layouts.controller.js";

@Module({ controllers: [LayoutsController, AdminLayoutsController] })
export class LayoutsModule {}
