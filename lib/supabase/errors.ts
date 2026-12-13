/**
 * Maps errors from Supabase (PostgREST / Postgres / Auth) to messages that are
 * safe to show to users. Never return `error.message` from the database
 * directly: it can reveal table names, constraints and internals.
 */

type PostgrestLikeError = { code?: string; message?: string };

/** Stable message codes raised by our own database functions (P0001). */
const DATABASE_MESSAGES: Record<string, string> = {
  NOT_AUTHENTICATED: "Your session has expired. Please log in again.",
  ALREADY_REGISTERED:
    "Your account is already set up as a business or supplier. Use a separate account to follow your own repairs.",
  NO_BUSINESS: "Only repair businesses can do this.",
  INVALID_INPUT:
    "Some of the details are not valid. Please check and try again.",
  NOT_FOUND: "This record could not be found. It may have been removed.",
  CUSTOMER_PHONE_EXISTS:
    "A customer with this phone number already exists. Search for them and choose them instead.",
  CUSTOMER_NOT_FOUND:
    "The selected customer could not be found. Please choose them again.",
  DEVICE_NOT_FOUND:
    "The selected device could not be found for this customer. Please choose it again.",
  STATUS_CHANGED:
    "This repair's status was changed in the meantime. The page has the latest status; please check and try again.",
  INVALID_STATUS_TRANSITION:
    "That status change is not allowed from the repair's current status.",
  NOTE_TOO_LONG: "The note must be 500 characters or fewer.",
  REPAIR_CLOSED:
    "This repair is closed (collected or cancelled), so it can no longer be changed or paid.",
  ATTACHMENT_LIMIT:
    "This repair already has the maximum of 20 photos. Remove one before adding another.",
  // Parts sourcing (Phase 4)
  NO_SUPPLIER: "Only parts suppliers can do this.",
  NOT_OWNER: "Only the account owner can do this.",
  CATEGORY_NOT_FOUND:
    "One of the chosen parts categories is not available. Refresh the page and choose again.",
  TOO_MANY_CATEGORIES: "Choose at most 30 parts categories.",
  REPAIR_NOT_FOUND:
    "The linked repair could not be found. Choose it again or remove the link.",
  NO_RECIPIENTS: "Choose at least one supplier to send the request to.",
  TOO_MANY_RECIPIENTS: "A request can be sent to at most 50 suppliers.",
  SUPPLIER_NOT_ELIGIBLE:
    "One of the chosen suppliers no longer supplies this category. Refresh the supplier list and choose again.",
  REQUEST_NOT_OPEN:
    "This parts request is no longer open (a quotation was accepted or it was cancelled).",
  QUOTE_CLOSED:
    "This quotation can no longer be changed because the request has been decided.",
  QUOTE_NOT_SUBMITTED: "Only a submitted quotation can be withdrawn.",
  QUOTE_NOT_AVAILABLE:
    "This quotation was withdrawn or is no longer available. The page has been refreshed.",
  QUOTE_CHANGED:
    "The supplier changed this quotation after you loaded the page. Check the updated details and accept again.",
  // Tracking and payments (Phase 5)
  REPAIR_CANCELLED:
    "This repair was cancelled. Only refunds can be recorded for it.",
  PAYMENT_EXCEEDS_BALANCE:
    "This amount is more than the balance due. If the price has changed, update the repair's estimate first.",
  REFUND_EXCEEDS_PAID: "A refund cannot be more than the amount paid so far.",
  DUPLICATE_PAYMENT_REFERENCE:
    "A payment with this method and transaction reference is already recorded. Check the payments list before recording it again.",
  PAYMENT_VOIDED: "This payment has already been voided.",
  VOID_BREAKS_BALANCE:
    "Voiding this would leave the payments inconsistent (for example, a refund larger than what was paid, or more paid than the estimate). Void the related record first or update the estimate.",
  CURRENCY_LOCKED:
    "The currency cannot be changed because payments are recorded in it. Void those payments first.",
  ESTIMATE_BELOW_PAID:
    "The estimate cannot be lower than the amount already paid. Record a refund first.",
  // Customer accounts (Phase 5B)
  NO_CUSTOMER_ACCOUNT:
    "Only customer accounts can save repairs. Log in with your personal customer account.",
  LINK_NOT_ACTIVE:
    "This tracking link has expired or been turned off. Ask the shop for a new one.",
  // Customer payments and deposits (Phase 5B)
  PAYMENT_REQUIRED:
    "The deposit for this repair has not been paid yet. Record or confirm the deposit first (or the owner can waive it).",
  DEPOSIT_LOCKED:
    "The deposit can only be changed before the repair work starts.",
  DEPOSIT_NEEDS_ESTIMATE: "Set an estimate before asking for a deposit.",
  DEPOSIT_ABOVE_ESTIMATE: "The deposit cannot be more than the estimate.",
  PESEPAY_KEYS_REQUIRED:
    "Enter both the Pesepay integration key and the encryption key.",
  NO_ESTIMATE:
    "The shop has not set a price yet. You can pay once you have an estimate.",
  PESEPAY_UNAVAILABLE:
    "Online payment is not available for this shop right now. Use one of the other ways to pay.",
  TOO_MANY_ATTEMPTS:
    "Too many payment attempts for this repair. Please wait a while or use another way to pay.",
  TOO_MANY_NOTICES:
    "You have already told the shop about several payments. Please wait for them to confirm.",
  NOTICE_NOT_PENDING:
    "This payment notice was already confirmed or rejected. The page has the latest state.",
  // Team and settings (Phase 6)
  TOO_MANY_INVITES:
    "You already have 10 open invite links. Cancel one you no longer need before creating another.",
  INVITE_NOT_ACTIVE:
    "This invite link has already been used, was cancelled, or has expired. Ask the owner for a new one.",
  ALREADY_IN_ORGANISATION:
    "This account is already set up as a business, supplier or customer account. Log out and join with a different account.",
  CANNOT_REMOVE_OWNER: "The owner cannot be removed from the team.",
};

/** Friendly messages for specific unique constraints (SQLSTATE 23505). */
const UNIQUE_CONSTRAINT_MESSAGES: Record<string, string> = {
  customers_business_phone_key:
    "A customer with this phone number already exists.",
  payments_reference_key: DATABASE_MESSAGES.DUPLICATE_PAYMENT_REFERENCE!,
};

export function databaseErrorMessage(error: PostgrestLikeError): string {
  if (
    error.code === "P0001" &&
    error.message &&
    error.message in DATABASE_MESSAGES
  ) {
    return DATABASE_MESSAGES[error.message]!;
  }
  switch (error.code) {
    case "23514": // check_violation
    case "22001": // string_data_right_truncation
    case "23502": // not_null_violation
    case "22P02": // invalid_text_representation (e.g. bad enum value)
    case "22003": // numeric_value_out_of_range (e.g. quantity too large)
      return "Some of the details are not valid. Please check and try again.";
    case "23505": {
      // unique_violation: the message names the constraint. It is inspected
      // here but never shown.
      const constraint = Object.keys(UNIQUE_CONSTRAINT_MESSAGES).find((name) =>
        error.message?.includes(name),
      );
      return constraint
        ? UNIQUE_CONSTRAINT_MESSAGES[constraint]!
        : "This record already exists.";
    }
    case "23503": // foreign_key_violation
      return "A linked record no longer exists. Refresh the page and try again.";
    case "42501": // insufficient_privilege (RLS / grants)
      return "You do not have permission to do that.";
    case "PGRST301": // JWT expired / invalid
      return DATABASE_MESSAGES.NOT_AUTHENTICATED!;
    default:
      return "Something went wrong. Please try again in a moment.";
  }
}

type AuthLikeError = { code?: string; status?: number };

export function authErrorMessage(error: AuthLikeError): string {
  switch (error.code) {
    case "invalid_credentials":
      return "Incorrect email or password.";
    case "email_not_confirmed":
      return "Please confirm your email address first. Check your inbox for the link.";
    case "user_already_exists":
    case "email_exists":
      // With email confirmation on, Supabase normally hides whether an email
      // is registered (sign-up "succeeds" without sending a second account).
      // If this code does appear, stay vague so account existence is not
      // confirmed to whoever is typing.
      return "Unable to create an account with this email.";
    case "weak_password":
      return "Choose a stronger password (at least 8 characters, mixing letters and numbers).";
    case "over_request_rate_limit":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "over_email_send_rate_limit":
      // Supabase's built-in email sender allows only a few emails per hour
      // per project until custom SMTP is set up.
      return "We can't send more emails right now. Please try again in about an hour.";
    case "otp_expired":
      return "This link has expired. Please request a new one.";
    case "same_password":
      return "The new password must be different from your current one.";
    case "reauthentication_needed":
    case "session_expired":
      return "For your security, please log out, log back in and try again.";
    default:
      return "Something went wrong. Please try again in a moment.";
  }
}
