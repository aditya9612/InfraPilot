export interface SupplierFormValues {
  supplier_name: string;
  contact_person: string;
  phone_email: string;
  gst_number: string;
  address: string;
  material_master_ids: number[];
}

export const GST_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}[Z]{1}[0-9A-Z]{1}$/;

const EMAIL_SEGMENT_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_SEGMENT_RE = /^\+?[0-9]{10,15}$/;

export const isValidPhoneEmail = (raw: string): boolean => {
  const value = raw.trim();
  if (!value) return true;
  if (value.length > 100) return false;
  if (EMAIL_SEGMENT_RE.test(value) || PHONE_SEGMENT_RE.test(value)) return true;

  // Support combined format such as "9876543210 | supplier@domain.com"
  const parts = value
    .split(/[|,/;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return false;
  return parts.every((part) => EMAIL_SEGMENT_RE.test(part) || PHONE_SEGMENT_RE.test(part));
};

export const extractSupplierFormValues = (s?: any | null): SupplierFormValues => {
  if (!s) {
    return {
      supplier_name: "",
      contact_person: "",
      phone_email: "",
      gst_number: "",
      address: "",
      material_master_ids: [],
    };
  }

  const combinedContact = [s.phone?.trim(), s.email?.trim()].filter(Boolean).join(" | ");
  const rawContact = String(s.phone_email ?? (s.contact || combinedContact || "")).trim();
  const rawContactPerson = s.contact_person ?? (s.contactPerson && s.contactPerson !== "N/A" ? s.contactPerson : "");
  const rawGst = s.gst_number ?? s.gst ?? "";
  const rawIds = Array.isArray(s.material_master_ids) ? s.material_master_ids : [];

  return {
    supplier_name: String(s.supplier_name ?? s.name ?? ""),
    contact_person: String(rawContactPerson || ""),
    phone_email: rawContact,
    gst_number: String(rawGst || "").toUpperCase(),
    address: String(s.address || ""),
    material_master_ids: Array.from(
      new Set<number>(
        rawIds.map((id: any) => Number(id)).filter((id: number) => Number.isFinite(id) && id > 0)
      )
    ),
  };
};

export const validateSupplierFormValues = (values: SupplierFormValues): Record<string, string> => {
  const errors: Record<string, string> = {};
  const supplierName = values.supplier_name.trim();
  const contactPerson = values.contact_person.trim();
  const phoneEmail = values.phone_email.trim();
  const gstNumber = values.gst_number.trim().toUpperCase();
  const address = values.address.trim();

  if (!supplierName) {
    errors.supplier_name = "Supplier name is required.";
  } else if (supplierName.length < 3) {
    errors.supplier_name = "Supplier name must be at least 3 characters.";
  } else if (supplierName.length > 255) {
    errors.supplier_name = "Supplier name must not exceed 255 characters.";
  }

  if (contactPerson && contactPerson.length > 255) {
    errors.contact_person = "Contact person must not exceed 255 characters.";
  }

  if (phoneEmail && !isValidPhoneEmail(phoneEmail)) {
    errors.phone_email = "Enter a valid phone (10-15 digits), email, or 'phone | email' (max 100 chars).";
  }

  if (gstNumber && !GST_PATTERN.test(gstNumber)) {
    errors.gst_number = "Invalid GST format (e.g. 27ABCDE1234F1Z5).";
  }

  if (address && address.length > 255) {
    errors.address = "Address must not exceed 255 characters.";
  }

  return errors;
};

export const toSupplierRequestBody = (values: SupplierFormValues) => ({
  supplier_name: values.supplier_name.trim(),
  contact_person: values.contact_person.trim() || null,
  phone_email: values.phone_email.trim() || null,
  gst_number: values.gst_number.trim() ? values.gst_number.trim().toUpperCase() : null,
  address: values.address.trim() || null,
  material_master_ids: Array.from(
    new Set<number>(
      values.material_master_ids
        .map((id) => Number(id))
        .filter((id) => Number.isFinite(id) && id > 0)
    )
  ),
});
