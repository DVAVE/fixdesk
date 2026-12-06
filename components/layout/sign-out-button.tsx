import { LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";

/** Real sign-out: posts to the signOut Server Function, then redirects. */
export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action={signOut} className={className}>
      <Button
        type="submit"
        variant="ghost"
        size="sm"
        className="w-full justify-start"
      >
        <LogOut aria-hidden="true" />
        <span>Log out</span>
      </Button>
    </form>
  );
}
