import { Controller, Get, Module } from "@nestjs/common";
import { RouterModule } from "@nestjs/core";
import { AdminModule } from "./admin/admin.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { CatalogueModule } from "./catalogue/catalogue.module.js";
import { CommerceModule } from "./commerce/commerce.module.js";
import { CommonModule } from "./common/common.module.js";
import { DesignsModule } from "./designs/designs.module.js";
import { LayoutsModule } from "./layouts/layouts.module.js";
import { PaymentsModule } from "./payments/payments.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { ProductionModule } from "./production/production.module.js";

@Controller("health")
class HealthController {
  @Get()
  health() {
    return { status: "ok" };
  }
}

@Module({
  imports: [
    PrismaModule,
    CommonModule,
    AuthModule,
    CatalogueModule,
    DesignsModule,
    LayoutsModule,
    CommerceModule,
    PaymentsModule,
    ProductionModule,
    AdminModule,
    RouterModule.register([]),
  ],
  controllers: [HealthController],
})
export class AppModule {}
