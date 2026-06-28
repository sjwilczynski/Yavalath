import { ClerkProvider, useAuth } from "@clerk/clerk-react";
import { ConvexProvider } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import App from "./App";
import { createConvexClient } from "./online/convexClient";
import { selectProviderMode } from "./online/providerMode";

export default function AppProviders() {
  const mode = selectProviderMode(import.meta.env);

  if (mode === "clerk") {
    return (
      <ClerkProvider publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY!}>
        <ConvexProviderWithClerk client={createConvexClient()} useAuth={useAuth}>
          <App authEnabled={true} />
        </ConvexProviderWithClerk>
      </ClerkProvider>
    );
  }

  if (mode === "convex") {
    return (
      <ConvexProvider client={createConvexClient()}>
        <App />
      </ConvexProvider>
    );
  }

  return <App />;
}
