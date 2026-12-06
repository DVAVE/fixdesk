"use client";

import { ImagePlus } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { cn } from "@/lib/utils";

import { uploadRepairAttachment } from "../actions";
import {
  ALLOWED_IMAGE_TYPES,
  formatFileSize,
  MAX_UPLOAD_BYTES,
  RESIZE_MAX_DIMENSION,
} from "../attachments";

/** Photos below this size in an accepted format are uploaded unchanged. */
const RESIZE_THRESHOLD_BYTES = 1024 * 1024;

/**
 * Shrinks large photos in the browser before upload: phone cameras produce
 * 3–10 MB files, which are slow and costly on mobile data. Falls back to the
 * original file if the browser cannot decode it (the server then validates
 * the real file type anyway).
 */
async function prepareImage(file: File): Promise<File> {
  const accepted = (ALLOWED_IMAGE_TYPES as readonly string[]).includes(
    file.type,
  );
  if (accepted && file.size <= RESIZE_THRESHOLD_BYTES) return file;

  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const scale = Math.min(
      1,
      RESIZE_MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
    );
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    // JPEG has no transparency: paint a white background first.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob) return file;
    const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export function RepairPhotoUpload({
  repairJobId,
  remaining,
}: {
  repairJobId: string;
  /** Photos that can still be added before the per-repair limit. */
  remaining: number;
}) {
  const fileInputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [visibility, setVisibility] = useState<"internal" | "customer">(
    "internal",
  );
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (remaining <= 0) {
    return (
      <p className="text-sm text-muted-foreground">
        This repair has the maximum number of photos. Remove one to add another.
      </p>
    );
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!file) {
      setError("Choose a photo to upload.");
      return;
    }
    setPending(true);
    try {
      const prepared = await prepareImage(file);
      if (prepared.size > MAX_UPLOAD_BYTES) {
        setError(
          `This photo is ${formatFileSize(prepared.size)} even after resizing. The limit is 4 MB.`,
        );
        return;
      }
      const formData = new FormData();
      formData.set("repairJobId", repairJobId);
      formData.set("visibility", visibility);
      formData.set("caption", caption);
      formData.set("file", prepared);

      const result = await uploadRepairAttachment(formData);
      if (result.ok) {
        toast.success("Photo added.");
        setFile(null);
        setCaption("");
        if (fileInput.current) fileInput.current.value = "";
      } else {
        setError(result.message);
      }
    } catch {
      setError(NETWORK_ERROR_MESSAGE);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={error} />
      <div className="grid gap-1.5">
        <Label htmlFor={fileInputId}>Photo</Label>
        <input
          ref={fileInput}
          id={fileInputId}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          className="block w-full rounded-lg border border-input bg-card text-sm file:mr-3 file:h-10 file:border-0 file:bg-secondary file:px-4 file:text-sm file:font-medium file:text-secondary-foreground hover:file:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          aria-describedby={`${fileInputId}-hint`}
        />
        <p id={`${fileInputId}-hint`} className="text-xs text-muted-foreground">
          JPEG, PNG or WebP. Large photos are resized automatically. {remaining}{" "}
          of 20 remaining.
        </p>
      </div>
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">Who can see it?</legend>
        {(
          [
            ["internal", "Internal only"],
            ["customer", "Customer can see it"],
          ] as const
        ).map(([value, label]) => (
          <label
            key={value}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              visibility === value
                ? "border-primary bg-accent"
                : "hover:bg-muted",
            )}
          >
            <input
              type="radio"
              name="photo-visibility"
              value={value}
              checked={visibility === value}
              onChange={() => setVisibility(value)}
              className="size-4 accent-primary"
            />
            {label}
          </label>
        ))}
      </fieldset>
      <TextField
        id="photo-caption"
        label="Caption (optional)"
        maxLength={200}
        value={caption}
        onChange={(event) => setCaption(event.target.value)}
        placeholder="Damage on arrival"
      />
      <div className="flex justify-end">
        <Button type="submit" disabled={pending || !file}>
          <ImagePlus aria-hidden="true" />
          {pending ? "Uploading…" : "Upload photo"}
        </Button>
      </div>
    </form>
  );
}
