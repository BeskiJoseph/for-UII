import { createParamDecorator, SetMetadata } from "@nestjs/common";
export const AUTH_KEY = "magicalmails:auth";
/** Marks a route as requiring a signed-in user. Routes without this decorator are public. */
export const Auth = (options) => SetMetadata(AUTH_KEY, options);
/** Injects the authenticated context set by AuthGuard. */
export const Ctx = createParamDecorator((_data, ctx) => {
    return ctx.switchToHttp().getRequest().auth;
});
/** Client IP as seen by Fastify (trustProxy is configured in main.ts). */
export const ClientIp = createParamDecorator((_data, ctx) => {
    return ctx.switchToHttp().getRequest().ip;
});
//# sourceMappingURL=auth.decorator.js.map