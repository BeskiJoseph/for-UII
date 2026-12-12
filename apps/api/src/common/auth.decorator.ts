import { createParamDecorator, SetMetadata, type ExecutionContext } from "@nestjs/common";
import type { AuthContext, AuthOptions } from "./auth.types.js";

export const AUTH_KEY = "magicalmails:auth";

/** Marks a route as requiring a signed-in user. Routes without this decorator are public. */
export const Auth = (options: AuthOptions) => SetMetadata(AUTH_KEY, options);

/** Injects the authenticated context set by AuthGuard. */
export const Ctx = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthContext => {
  return ctx.switchToHttp().getRequest().auth as AuthContext;
});

/** Client IP as seen by Fastify (trustProxy is configured in main.ts). */
export const ClientIp = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  return ctx.switchToHttp().getRequest().ip as string;
});
