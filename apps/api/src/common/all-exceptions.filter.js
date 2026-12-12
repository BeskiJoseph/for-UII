var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var AllExceptionsFilter_1;
import { Catch, HttpException, HttpStatus, Logger, } from "@nestjs/common";
import { isProd, allowedOrigins } from "../config.js";
let AllExceptionsFilter = AllExceptionsFilter_1 = class AllExceptionsFilter {
    logger = new Logger(AllExceptionsFilter_1.name);
    catch(exception, host) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse();
        const request = ctx.getRequest();
        // Ensure valid CORS headers are present on error responses for allowed origins
        const origin = request.headers?.origin;
        if (origin && typeof origin === "string" && allowedOrigins.includes(origin)) {
            response.header("Access-Control-Allow-Origin", origin);
            response.header("Access-Control-Allow-Credentials", "true");
        }
        let status = HttpStatus.INTERNAL_SERVER_ERROR;
        let message = "Internal server error";
        let fields = undefined;
        const anyErr = exception;
        if (exception instanceof HttpException) {
            status = exception.getStatus();
            const res = exception.getResponse();
            if (typeof res === "string") {
                message = res;
            }
            else if (typeof res === "object" && res !== null) {
                const obj = res;
                message = obj.message || exception.message;
                if (obj.fields && typeof obj.fields === "object") {
                    fields = obj.fields;
                }
            }
        }
        else if (anyErr && typeof (anyErr.statusCode ?? anyErr.status) === "number") {
            const code = (anyErr.statusCode ?? anyErr.status);
            if (code >= 400 && code < 600) {
                status = code;
                message = anyErr.message || (code === 413 ? "Payload too large." : "Request failed.");
            }
        }
        else {
            const err = exception;
            this.logger.error(`[${request.method}] ${request.url} - Unhandled Exception: ${err?.message ?? exception}`, err?.stack);
            if (!isProd) {
                message = err?.message || "Internal server error";
            }
        }
        const payload = {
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
};
AllExceptionsFilter = AllExceptionsFilter_1 = __decorate([
    Catch()
], AllExceptionsFilter);
export { AllExceptionsFilter };
//# sourceMappingURL=all-exceptions.filter.js.map