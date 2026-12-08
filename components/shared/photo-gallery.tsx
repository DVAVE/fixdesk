"use client";

import { ChevronLeft, ChevronRight, ImageOff, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { type ReactNode, useState } from "react";

import { Button } from "@/components/ui/button";

export type GalleryPhoto = {
  id: string;
  /** Null when the signed URL could not be created. */
  url: string | null;
  caption: string | null;
  alt?: string;
  /** Extra content under the thumbnail (badges, delete button). */
  footer?: ReactNode;
};

/**
 * Photo grid that opens each photo full screen in a viewer with a close (X)
 * button. Esc, tapping outside the photo or the X closes it; arrows move
 * between photos. Plain <img>: short-lived signed URLs must not be cached by
 * the image optimiser.
 */
export function PhotoGallery({
  photos,
  fallbackAlt,
}: {
  photos: GalleryPhoto[];
  fallbackAlt: string;
}) {
  // Only photos that loaded can be opened in the viewer.
  const viewable = photos.filter(
    (photo): photo is GalleryPhoto & { url: string } => photo.url !== null,
  );
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const current = openIndex === null ? null : (viewable[openIndex] ?? null);
  const many = viewable.length > 1;

  function move(step: number) {
    setOpenIndex((index) =>
      index === null
        ? null
        : (index + step + viewable.length) % viewable.length,
    );
  }

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((photo, index) => {
          const alt = photo.alt ?? photo.caption ?? fallbackAlt;
          const viewIndex = viewable.findIndex((item) => item.id === photo.id);
          return (
            <li
              key={photo.id}
              className="overflow-hidden rounded-lg border bg-background"
            >
              {photo.url ? (
                <button
                  type="button"
                  onClick={() => setOpenIndex(viewIndex)}
                  className="block aspect-square w-full bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  aria-label={`Open photo ${index + 1}${photo.caption ? `: ${photo.caption}` : ""}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.url}
                    alt={alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="size-full object-cover"
                  />
                </button>
              ) : (
                <div className="flex aspect-square flex-col items-center justify-center gap-1 bg-muted text-xs text-muted-foreground">
                  <ImageOff className="size-5" aria-hidden="true" />
                  Unavailable
                </div>
              )}
              {photo.footer ??
                (photo.caption ? (
                  <p className="p-2 text-xs">{photo.caption}</p>
                ) : null)}
            </li>
          );
        })}
      </ul>

      <DialogPrimitive.Root
        open={current !== null}
        onOpenChange={(open) => {
          if (!open) setOpenIndex(null);
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/90 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
          <DialogPrimitive.Content
            className="fixed inset-0 z-50 flex flex-col outline-none"
            onKeyDown={(event) => {
              if (!many) return;
              if (event.key === "ArrowRight") move(1);
              if (event.key === "ArrowLeft") move(-1);
            }}
            aria-describedby={undefined}
          >
            <div className="flex items-center justify-between gap-3 p-3 text-white">
              <DialogPrimitive.Title className="truncate text-sm font-medium">
                {many && openIndex !== null
                  ? `Photo ${openIndex + 1} of ${viewable.length}`
                  : "Photo"}
              </DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="shrink-0"
                >
                  <X aria-hidden="true" />
                  Close
                </Button>
              </DialogPrimitive.Close>
            </div>
            <div
              className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-3"
              onClick={(event) => {
                if (event.target === event.currentTarget) setOpenIndex(null);
              }}
            >
              {current ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={current.url}
                  alt={current.alt ?? current.caption ?? fallbackAlt}
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full rounded-md object-contain"
                />
              ) : null}
              {many ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full opacity-90"
                    onClick={() => move(-1)}
                    aria-label="Previous photo"
                  >
                    <ChevronLeft aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full opacity-90"
                    onClick={() => move(1)}
                    aria-label="Next photo"
                  >
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </>
              ) : null}
            </div>
            {current?.caption ? (
              <p className="px-4 pb-5 text-center text-sm text-white/90">
                {current.caption}
              </p>
            ) : null}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
