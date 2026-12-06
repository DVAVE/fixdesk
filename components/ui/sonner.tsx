"use client";

import { Toaster as SonnerToaster, type ToasterProps } from "sonner";

/** App-wide toast container, styled with the design tokens. */
export function Toaster(props: ToasterProps) {
  return (
    <SonnerToaster
      position="top-center"
      closeButton
      richColors
      toastOptions={{
        classNames: {
          toast: "rounded-xl border border-border font-sans text-sm shadow-lg",
        },
      }}
      {...props}
    />
  );
}
