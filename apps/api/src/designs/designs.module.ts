import { Module } from "@nestjs/common";
import { DesignsController } from "./designs.controller.js";

@Module({ controllers: [DesignsController] })
export class DesignsModule {}
