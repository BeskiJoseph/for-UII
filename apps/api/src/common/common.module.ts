import { Global, Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { AllExceptionsFilter } from "./all-exceptions.filter.js";
import { AuditService } from "./audit.service.js";
import { AuthGuard } from "./auth.guard.js";
import { RateLimiter } from "./rate-limiter.service.js";
import { SessionService } from "./session.service.js";
import { StorageService } from "./storage.service.js";

@Global()
@Module({
  providers: [
    SessionService,
    AuditService,
    RateLimiter,
    StorageService,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
  exports: [SessionService, AuditService, RateLimiter, StorageService],
})
export class CommonModule {}

