import { Body, Controller, Headers, HttpCode, Inject, Param, Post, Req, Res } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import type { AuthContext } from "../common/auth.types.js";
import { parse } from "../common/zod.js";
import { PaymentsService } from "./payments.service.js";
import { WebhookService } from "./webhook.service.js";

const verifySchema = z.object({
  razorpay_order_id: z.string().trim().min(5).max(64).regex(/^order_[A-Za-z0-9]+$/),
  razorpay_payment_id: z.string().trim().min(5).max(64).regex(/^pay_[A-Za-z0-9]+$/),
  razorpay_signature: z.string().trim().min(32).max(200).regex(/^[0-9a-fA-F]+$/),
});

/** Customer-facing payment endpoints. */
@Controller("orders")
export class PaymentsController {
  constructor(@Inject(PaymentsService) private readonly payments: PaymentsService) {}

  /** (Re)opens the payment for an unpaid order: returns what Razorpay Checkout needs. Used for retry and resume. */
  @Post(":id/payment")
  @HttpCode(200)
  @Auth({ audience: "shop", roles: ["CUSTOMER"] })
  session(@Ctx() ctx: AuthContext, @Param("id") id: string) {
    return this.payments.ensureSession(id, ctx.user.id);
  }

  /** Browser callback after Razorpay Checkout. Verified server-side; the browser's word alone never marks an order paid. */
  @Post(":id/payment/verify")
  @HttpCode(200)
  @Auth({ audience: "shop", roles: ["CUSTOMER"] })
  verify(@Ctx() ctx: AuthContext, @Param("id") id: string, @Body() body: unknown, @ClientIp() ip: string) {
    return this.payments.confirmFromBrowser(ctx.user.id, id, parse(verifySchema, body), ip);
  }
}

/**
 * Razorpay webhook receiver. Public (no cookie): authenticity comes only from the HMAC signature over the raw body.
 * `req.rawBody` is the exact bytes Fastify received (NestFactory is created with rawBody: true).
 */
@Controller("webhooks")
export class WebhooksController {
  constructor(@Inject(WebhookService) private readonly webhooks: WebhookService) {}

  @Post("razorpay")
  async razorpay(
    @Req() req: FastifyRequest & { rawBody?: Buffer },
    @Headers("x-razorpay-signature") signature: string | undefined,
    @Headers("x-razorpay-event-id") eventId: string | undefined,
    @Res() res: FastifyReply,
  ) {
    const result = await this.webhooks.handle(req.rawBody, signature, eventId);
    // Full reply control: Nest would otherwise re-apply its default 201 over the status chosen here.
    return res.status(result.httpStatus).send(result.body);
  }
}
