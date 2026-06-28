import { useEffect, useRef } from "react";
import {
  SignedIn,
  SignedOut,
  SignInButton,
  UserButton,
  useUser,
} from "@clerk/clerk-react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import Button from "../ui/Button";
import { associateGuestOnSignIn } from "./identity";

function GuestAssociationEffect() {
  const { isSignedIn, user } = useUser();
  const associateGuest = useMutation(api.rooms.associateGuest);
  const associatedUserRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isSignedIn || user === null || user === undefined) return;
    if (associatedUserRef.current === user.id) return;
    associatedUserRef.current = user.id;

    void associateGuestOnSignIn({
      userId: user.id,
      associate: async ({ guestId }) => {
        await associateGuest({ guestId });
      },
    }).catch(() => {
      associatedUserRef.current = null;
    });
  }, [associateGuest, isSignedIn, user]);

  return null;
}

export default function AuthStatus() {
  return (
    <div className="mt-4 flex items-center justify-center gap-3 text-sm text-cell-edge">
      <GuestAssociationEffect />
      <SignedOut>
        <span>Playing as guest.</span>
        <SignInButton mode="modal">
          <Button type="button" variant="ghost" className="px-3 py-1">
            Sign in
          </Button>
        </SignInButton>
      </SignedOut>
      <SignedIn>
        <span>Signed in.</span>
        <UserButton />
      </SignedIn>
    </div>
  );
}
