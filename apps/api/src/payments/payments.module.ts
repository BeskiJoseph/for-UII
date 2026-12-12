import { Module } from "@nestjs/common";
import { getPaymentConfig } from "./payment-config.js";
import { DisabledGateway, PaymentGateway } from "./payment-gateway.js";
import { PaymentSweeper } from "./payment-sweeper.js";
import { PaymentsController, WebhooksController } from "./payments.controller.js";
import { PaymentsService } from "./payments.service.js";
import { RazorpayGateway } from "./razorpay-gateway.js";
import { RefundsService } from "./refunds.service.js";
import { WebhookService } from "./webhook.service.js";

@Module({
  controllers: [PaymentsController, WebhooksController],
  providers: [
    {
      provide: PaymentGateway,
      // Validates the payment configuration when the module is built, so a bad setup stops the API from starting.
      useFactory: (): PaymentGateway => {
        const c = getPaymentConfig();
        return c.provider === "razorpay" ? new RazorpayGateway(c) : new DisabledGateway();
      },
    },
    PaymentsService,
    RefundsService,
    WebhookService,
    PaymentSweeper,
  ],
  exports: [PaymentsService, RefundsService, PaymentGateway],
})
export class PaymentsModule {}
