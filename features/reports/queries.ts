import "server-only";

import { createClient } from "@/lib/supabase/server";

import {
  type BusinessReport,
  businessReportSchema,
  type SupplierReport,
  supplierReportSchema,
} from "./schemas";

/**
 * Report reads. Both database functions run with the caller's RLS, so they
 * only ever count the caller's own records.
 */

export async function getBusinessReport(
  businessId: string,
  from: string,
  to: string,
): Promise<BusinessReport> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("business_report", {
    p_business_id: businessId,
    p_from: from,
    p_to: to,
  });
  if (error) throw new Error(`Business report failed: ${error.code}`);
  return businessReportSchema.parse(data);
}

export async function getSupplierReport(
  supplierId: string,
  from: string,
  to: string,
): Promise<SupplierReport> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("supplier_report", {
    p_supplier_id: supplierId,
    p_from: from,
    p_to: to,
  });
  if (error) throw new Error(`Supplier report failed: ${error.code}`);
  return supplierReportSchema.parse(data);
}
