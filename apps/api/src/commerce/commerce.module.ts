import { Module } from "@nestjs/common";
import { PaymentsModule } from "../payments/payments.module.js";
import { CartController } from "./cart.controller.js";
import { OrdersController } from "./orders.controller.js";

@Module({ imports: [PaymentsModule], controllers: [CartController, OrdersController] })
export class CommerceModule {}
