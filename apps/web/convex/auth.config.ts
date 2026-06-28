import type { AuthConfig } from "convex/server";

const clerkIssuer = process.env.CLERK_JWT_ISSUER_DOMAIN;

export default {
  providers:
    clerkIssuer === undefined || clerkIssuer.length === 0
      ? []
      : [{ domain: clerkIssuer, applicationID: "convex" }],
} satisfies AuthConfig;
