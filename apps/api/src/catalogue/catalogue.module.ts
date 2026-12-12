import { Module } from "@nestjs/common";
import { AdminCatalogueController, CatalogueController } from "./catalogue.controller.js";
import { AdminConfigController, ProductionOptionsController } from "./config.controller.js";

@Module({ controllers: [CatalogueController, AdminCatalogueController, AdminConfigController, ProductionOptionsController] })
export class CatalogueModule {}
