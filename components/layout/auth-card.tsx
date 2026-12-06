import { Wrench } from "lucide-react";
import { type ReactNode } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { siteConfig } from "@/config/site";

type AuthCardProps = {
  title: string;
  description?: string;
  children: ReactNode;
  /** Wider card for longer forms (onboarding). */
  wide?: boolean;
};

/** Centred card layout for sign-in, sign-up and onboarding screens. */
export function AuthCard({
  title,
  description,
  children,
  wide,
}: AuthCardProps) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-2 font-semibold">
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Wrench className="size-4" aria-hidden="true" />
        </span>
        {siteConfig.name}
      </div>
      <Card className={wide ? "w-full max-w-xl" : "w-full max-w-sm"}>
        <CardHeader>
          <CardTitle className="text-xl">
            <h1>{title}</h1>
          </CardTitle>
          {description ? (
            <CardDescription>{description}</CardDescription>
          ) : null}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </main>
  );
}
