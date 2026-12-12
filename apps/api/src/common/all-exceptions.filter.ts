import {
  type ArgumentsHost,
  type ExceptionFilter,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { isProd, allowedOrigins } from "../config.js";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();

    // Ensure valid CORS headers are present on error responses for allowed origins
    const origin = request.headers?.origin;
    if (origin && typeof origin === "string" && allowedOrigins.includes(origin)) {
      response.header("Access-Control-Allow-Origin", origin);
      response.header("Access-Control-Allow-Credentials", "true");
    }

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = "Internal server error";
    let fields: Record<string, string> | undefined = undefined;

    const anyErr = exception as { statusCode?: number; status?: number; message?: string; fields?: Record<string, string> };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === "string") {
        message = res;
      } else if (typeof res === "object" && res !== null) {
        const obj = res as Record<string, unknown>;
        message = (obj.message as string) || exception.message;
        if (obj.fields && typeof obj.fields === "object") {
          fields = obj.fields as Record<string, string>;
        }
      }
    } else if (anyErr && typeof (anyErr.statusCode ?? anyErr.status) === "number") {
      const code = (anyErr.statusCode ?? anyErr.status)!;
      if (code >= 400 && code < 600) {
        status = code;
        message = anyErr.message || (code === 413 ? "Payload too large." : "Request failed.");
      }
    } else {
      const err = exception as Error;
      this.logger.error(
        `[${request.method}] ${request.url} - Unhandled Exception: ${err?.message ?? exception}`,
        err?.stack,
      );

      if (!isProd) {
        message = err?.message || "Internal server error";
      }
    }

    const payload: Record<string, unknown> = {
      statusCode: status,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    if (fields) {
      payload.fields = fields;
    }

    if (!isProd && status >= 500 && exception instanceof Error && exception.stack) {
      payload.stack = exception.stack;
    }

    response.status(status).send(payload);
  }
}
