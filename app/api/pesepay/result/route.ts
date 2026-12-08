import { NextResponse, type NextRequest } from "next/server";

import { confirmTransaction } from "@/lib/pesepay/service";
import { uuidSchema } from "@/lib/validation/fields";

/**
 * Pesepay's result URL: called by Pesepay when a payment changes status.
 *
 * The body is not trusted (anyone can call this URL). It only tells us
 * which transaction to look at; the server then asks Pesepay for the status
 * itself and records the payment once if it really succeeded.
 */
async function handle(request: NextRequest) {
  const id = uuidSchema.safeParse(
    request.nextUrl.searchParams.get("transaction"),
  );
  if (id.success) {
    try {
      await confirmTransaction(id.data);
    } catch (error) {
      console.error(
        "Pesepay result handling failed:",
        error instanceof Error ? error.message : "unknown",
      );
    }
  }
  // Always 200 so Pesepay does not keep retrying unknown transactions.
  return NextResponse.json(
    { received: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export const GET = handle;
export const POST = handle;
