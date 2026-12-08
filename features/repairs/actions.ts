"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import {
  listDevicesForCustomer,
  type PickerDevice,
  searchCustomersForPicker,
} from "@/features/customers/queries";
import { type ActionResult, validationFailure } from "@/lib/action-result";
import {
  getBusinessContext,
  NOT_A_BUSINESS_MESSAGE,
} from "@/lib/auth/business";
import { deliverQueuedEmails } from "@/lib/email/deliver";
import { moneyForDatabase } from "@/lib/money";
import { normaliseSearchTerm } from "@/lib/search";
import { databaseErrorMessage } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import { toNullable, uuidSchema } from "@/lib/validation/fields";

import {
  cleanFileName,
  detectImageType,
  IMAGE_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  REPAIR_ATTACHMENTS_BUCKET,
} from "./attachments";
import {
  type CustomerRepairRow,
  getRepairActivityStamp,
  listCustomerRepairs,
} from "./queries";
import {
  attachmentMetadataSchema,
  changeStatusSchema,
  repairDetailsSchema,
  repairIntakeSchema,
  repairNoteSchema,
} from "./schemas";

const notBusiness = (): ActionResult<never> => ({
  ok: false,
  message: NOT_A_BUSINESS_MESSAGE,
});

// -----------------------------------------------------------------------------
// Intake
// -----------------------------------------------------------------------------

/**
 * Creates a repair (and, if needed, the customer and device) in one database
 * transaction. Submitting the same form twice returns the repair created by
 * the first submission, thanks to the form's intake key.
 */
export async function createRepairIntake(
  input: unknown,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = repairIntakeSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("create_repair_intake", {
      p_intake_key: values.intakeKey,
      p_reported_fault: values.reportedFault,
      p_intake_condition: values.intakeCondition,
      p_estimate_amount:
        values.estimateAmount === undefined
          ? undefined
          : moneyForDatabase(values.estimateAmount),
      p_currency: values.currency,
      p_promised_at: values.promisedAt,
      ...(values.customer.kind === "existing"
        ? { p_customer_id: values.customer.id }
        : {
            p_customer_full_name: values.customer.fullName,
            p_customer_phone: values.customer.phone,
            p_customer_email: values.customer.email,
          }),
      ...(values.device.kind === "existing"
        ? { p_device_id: values.device.id }
        : {
            p_device_type: values.device.deviceType,
            p_device_brand: values.device.brand,
            p_device_model: values.device.model,
            p_device_serial_number: values.device.serialNumber,
            p_device_colour: values.device.colour,
          }),
    })
    .single();

  if (error) {
    console.error("Repair intake failed:", error.code, error.message);
    const message = databaseErrorMessage(error);
    if (error.message === "CUSTOMER_PHONE_EXISTS") {
      return {
        ok: false,
        message,
        fieldErrors: { customerPhone: [message] },
      };
    }
    return { ok: false, message };
  }

  // A customer account matched by email gets a "received" email.
  if (!data.already_existed) sendQueuedEmailsAfterResponse(data.repair_job_id);
  redirect(`/repairs/${data.repair_job_id}`);
}

/**
 * Sends a repair's queued customer emails once the response has gone out.
 * Best effort: anything not sent stays queued and is retried by
 * app/api/cron/deliver-emails.
 */
function sendQueuedEmailsAfterResponse(repairJobId: string) {
  after(async () => {
    try {
      await deliverQueuedEmails({ repairJobId });
    } catch (error) {
      console.error(
        "Email delivery after status change failed:",
        error instanceof Error ? error.name : "unknown",
      );
    }
  });
}

/** Customer search for the intake form. */
export async function searchIntakeCustomers(
  query: string,
): Promise<ActionResult<{ id: string; full_name: string; phone: string }[]>> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const search = normaliseSearchTerm(query);
  if (search.length < 2) return { ok: true, data: [] };

  try {
    const rows = await searchCustomersForPicker(context.business.id, search);
    return { ok: true, data: rows };
  } catch {
    return { ok: false, message: "Could not search customers. Try again." };
  }
}

/** Devices of the chosen customer, for the intake form. */
export async function listIntakeDevices(
  customerId: string,
): Promise<ActionResult<PickerDevice[]>> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const id = uuidSchema.safeParse(customerId);
  if (!id.success) return { ok: false, message: "Customer not found." };

  try {
    const rows = await listDevicesForCustomer(context.business.id, id.data);
    return { ok: true, data: rows };
  } catch {
    return { ok: false, message: "Could not load devices. Try again." };
  }
}

/** A returning customer's earlier repairs, shown while creating a new one. */
export async function listIntakeHistory(
  customerId: string,
): Promise<ActionResult<CustomerRepairRow[]>> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const id = uuidSchema.safeParse(customerId);
  if (!id.success) return { ok: false, message: "Customer not found." };

  try {
    const rows = await listCustomerRepairs(context.business.id, id.data, {
      limit: 10,
    });
    return { ok: true, data: rows };
  } catch {
    return { ok: false, message: "Could not load previous repairs." };
  }
}

/**
 * Polled by the open repair page: the current activity fingerprint, so the
 * page can re-render as soon as a customer pays or says they paid.
 */
export async function checkRepairActivity(
  repairJobId: string,
): Promise<ActionResult<string | null>> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const id = uuidSchema.safeParse(repairJobId);
  if (!id.success) return { ok: false, message: "Repair not found." };

  try {
    return { ok: true, data: await getRepairActivityStamp(id.data) };
  } catch {
    return { ok: false, message: "Could not check for updates." };
  }
}

// -----------------------------------------------------------------------------
// Diagnosis, estimate and job details
// -----------------------------------------------------------------------------

export async function updateRepairDetails(
  repairJobId: string,
  input: unknown,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const id = uuidSchema.safeParse(repairJobId);
  if (!id.success) return { ok: false, message: "Repair not found." };

  const parsed = repairDetailsSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("repair_jobs")
    .update({
      reported_fault: values.reportedFault,
      intake_condition: toNullable(values.intakeCondition),
      diagnosis: toNullable(values.diagnosis),
      estimate_amount:
        values.estimateAmount === undefined
          ? null
          : moneyForDatabase(values.estimateAmount),
      currency: values.currency,
      promised_at: toNullable(values.promisedAt),
    })
    .eq("business_id", context.business.id)
    .eq("id", id.data)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Update repair failed:", error.code);
    return { ok: false, message: databaseErrorMessage(error) };
  }
  if (!data) return { ok: false, message: "Repair not found." };

  refresh();
  return { ok: true, data: undefined };
}

// -----------------------------------------------------------------------------
// Status
// -----------------------------------------------------------------------------

export async function changeRepairStatus(
  input: unknown,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = changeStatusSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("change_repair_status", {
    p_repair_job_id: values.repairJobId,
    p_expected_status: values.expectedStatus,
    p_new_status: values.newStatus,
    p_note: values.note,
  });

  if (error) {
    console.error("Status change failed:", error.code, error.message);
    // Show the latest status if it changed underneath the user.
    if (error.message === "STATUS_CHANGED") refresh();
    return { ok: false, message: databaseErrorMessage(error) };
  }

  // The status change queued emails to customers following the repair
  // (in the same transaction); send them after responding.
  sendQueuedEmailsAfterResponse(values.repairJobId);
  refresh();
  return { ok: true, data: undefined };
}

// -----------------------------------------------------------------------------
// Notes
// -----------------------------------------------------------------------------

export async function addRepairNote(input: unknown): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = repairNoteSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("repair_notes").insert({
    business_id: context.business.id,
    repair_job_id: values.repairJobId,
    visibility: values.visibility,
    body: values.body,
  });

  if (error) {
    console.error("Add note failed:", error.code);
    return {
      ok: false,
      message:
        error.code === "23503"
          ? "Repair not found."
          : databaseErrorMessage(error),
    };
  }

  refresh();
  return { ok: true, data: undefined };
}

// -----------------------------------------------------------------------------
// Photos
// -----------------------------------------------------------------------------

/**
 * Uploads one photo. The file type is detected from its bytes (the browser's
 * MIME type and file name are not trusted), the size is checked, and the
 * file goes to a private bucket under "<business>/<repair>/". If recording
 * the photo in the database fails, the uploaded file is removed again.
 */
export async function uploadRepairAttachment(
  formData: FormData,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const metadata = attachmentMetadataSchema.safeParse({
    repairJobId: formData.get("repairJobId"),
    visibility: formData.get("visibility") ?? "internal",
    caption: formData.get("caption") ?? undefined,
  });
  if (!metadata.success) return validationFailure(metadata.error);
  const { repairJobId, visibility, caption } = metadata.data;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return fileError("Choose a photo to upload.");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return fileError("The photo is too large. The limit is 4 MB.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = detectImageType(bytes);
  if (!contentType) {
    return fileError("Only JPEG, PNG or WebP photos can be uploaded.");
  }

  const supabase = await createClient();
  const { data: job, error: jobError } = await supabase
    .from("repair_jobs")
    .select("id")
    .eq("business_id", context.business.id)
    .eq("id", repairJobId)
    .maybeSingle();
  if (jobError) {
    console.error("Attachment repair lookup failed:", jobError.code);
    return { ok: false, message: databaseErrorMessage(jobError) };
  }
  if (!job) return { ok: false, message: "Repair not found." };

  const attachmentId = crypto.randomUUID();
  const storagePath = `${context.business.id}/${job.id}/${attachmentId}.${IMAGE_EXTENSIONS[contentType]}`;

  const { error: uploadError } = await supabase.storage
    .from(REPAIR_ATTACHMENTS_BUCKET)
    .upload(storagePath, bytes, {
      contentType,
      upsert: false,
      cacheControl: "3600",
    });
  if (uploadError) {
    console.error("Photo upload failed:", uploadError.name);
    return {
      ok: false,
      message:
        "The photo could not be uploaded. Check your connection and try again.",
    };
  }

  const { error: insertError } = await supabase
    .from("repair_attachments")
    .insert({
      id: attachmentId,
      business_id: context.business.id,
      repair_job_id: job.id,
      storage_path: storagePath,
      file_name: cleanFileName(file.name),
      content_type: contentType,
      size_bytes: bytes.byteLength,
      visibility,
      caption: toNullable(caption),
    });

  if (insertError) {
    console.error("Recording photo failed:", insertError.code);
    const { error: removeError } = await supabase.storage
      .from(REPAIR_ATTACHMENTS_BUCKET)
      .remove([storagePath]);
    if (removeError) {
      console.error("Removing orphaned photo failed:", removeError.name);
    }
    return { ok: false, message: databaseErrorMessage(insertError) };
  }

  refresh();
  return { ok: true, data: undefined };
}

function fileError(message: string): ActionResult<never> {
  return { ok: false, message, fieldErrors: { file: [message] } };
}

export async function deleteRepairAttachment(
  attachmentId: string,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const id = uuidSchema.safeParse(attachmentId);
  if (!id.success) return { ok: false, message: "Photo not found." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("repair_attachments")
    .delete()
    .eq("business_id", context.business.id)
    .eq("id", id.data)
    .select("storage_path")
    .maybeSingle();

  if (error) {
    console.error("Delete photo failed:", error.code);
    return { ok: false, message: databaseErrorMessage(error) };
  }
  if (!data) return { ok: false, message: "Photo not found." };

  // The record is gone, so the photo no longer appears anywhere. A failed
  // file removal leaves an unreferenced file, which is logged for cleanup.
  const { error: removeError } = await supabase.storage
    .from(REPAIR_ATTACHMENTS_BUCKET)
    .remove([data.storage_path]);
  if (removeError) {
    console.error("Removing photo file failed:", removeError.name);
  }

  refresh();
  return { ok: true, data: undefined };
}
