export type ProviderMode = "clerk" | "convex" | "guest";

export interface ProviderEnv {
  readonly VITE_CONVEX_URL?: string;
  readonly VITE_CLERK_PUBLISHABLE_KEY?: string;
}

function hasValue(value: string | undefined): boolean {
  return value !== undefined && value.trim().length > 0;
}

export function selectProviderMode(env: ProviderEnv): ProviderMode {
  const hasConvex = hasValue(env.VITE_CONVEX_URL);
  const hasClerk = hasValue(env.VITE_CLERK_PUBLISHABLE_KEY);
  if (hasConvex && hasClerk) return "clerk";
  if (hasConvex) return "convex";
  return "guest";
}
