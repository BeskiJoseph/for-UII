import { Module } from "@nestjs/common";
import { AuthService } from "./auth.service.js";
import { ShopAuthController, StaffAuthController } from "./auth.controller.js";

@Module({
  controllers: [ShopAuthController, StaffAuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
