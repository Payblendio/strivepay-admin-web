/**
 * Rules and request shape for the "Add customer" dialog. The checks mirror the API's own (names, company,
 * registration number, email, phone), so mistakes are caught on the step where they were made; the API still
 * enforces everything, including which countries we serve.
 */

export type AccountType = "PERSONAL" | "BUSINESS";
export type StepKey = "type" | "company" | "customer" | "review";

export type CompanyDraft = { legalName: string; registrationNumber: string; country: string };
export type CustomerDraft = { givenName: string; familyName: string; email: string; country: string; phone: string };
export type Errors<T> = Partial<Record<keyof T, string>>;

export const EMPTY_COMPANY: CompanyDraft = { legalName: "", registrationNumber: "", country: "" };
export const EMPTY_CUSTOMER: CustomerDraft = { givenName: "", familyName: "", email: "", country: "NG", phone: "" };

const PERSON_NAME = /^\p{L}[\p{L}\p{M} .'\u2019-]*$/u;
const COMPANY_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,&'\u2019()/+-]*$/u;
const REGISTRATION_NUMBER = /^[A-Za-z0-9][A-Za-z0-9 ./-]{0,39}$/;
const EMAIL = /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
const PHONE = /^\+[1-9]\d{6,14}$/;

export function stepsFor(type: AccountType | undefined): StepKey[] {
  return type === "BUSINESS" ? ["type", "company", "customer", "review"] : ["type", "customer", "review"];
}

export function stepLabel(step: StepKey, type: AccountType | undefined) {
  if (step === "type") return "Account type";
  if (step === "company") return "Company";
  if (step === "customer") return type === "BUSINESS" ? "Owner" : "Customer";
  return "Review";
}

const squash = (value: string) => value.replace(/\s+/g, " ").trim();

export function normalizePhone(value: string) {
  return value.replace(/[\s().-]/g, "");
}

export function validateCompany(draft: CompanyDraft): Errors<CompanyDraft> {
  const errors: Errors<CompanyDraft> = {};
  const name = squash(draft.legalName);
  if (!name) errors.legalName = "Enter the company's legal name";
  else if ([...name].length > 150) errors.legalName = "Company name must be 150 characters or fewer";
  else if (!COMPANY_NAME.test(name)) errors.legalName = "Use letters, numbers, spaces and . , & ' ( ) / + - only";
  const number = squash(draft.registrationNumber);
  if (!number) errors.registrationNumber = "Enter the company registration number";
  else if (!REGISTRATION_NUMBER.test(number)) errors.registrationNumber = "Use letters, numbers, spaces, . / and - only (40 characters at most)";
  if (!/^[A-Za-z]{2}$/.test(draft.country)) errors.country = "Choose the country where the company is registered";
  return errors;
}

export function validateCustomer(draft: CustomerDraft): Errors<CustomerDraft> {
  const errors: Errors<CustomerDraft> = {};
  for (const [key, label] of [["givenName", "First name"], ["familyName", "Last name"]] as const) {
    const name = squash(draft[key]);
    if (!name) errors[key] = `Enter the ${label.toLowerCase()}`;
    else if ([...name].length > 60) errors[key] = `${label} must be 60 characters or fewer`;
    else if (!PERSON_NAME.test(name)) errors[key] = `${label} can only contain letters, spaces, hyphens, apostrophes and full stops`;
  }
  const email = draft.email.trim().toLowerCase();
  if (!email) errors.email = "Enter an email address";
  else if (email.length > 254 || !EMAIL.test(email)) errors.email = "Enter a valid email address";
  if (!/^[A-Za-z]{2}$/.test(draft.country)) errors.country = "Choose the country of residence";
  const phone = normalizePhone(draft.phone);
  if (phone && !PHONE.test(phone)) errors.phone = "Use international format, for example +2348012345678";
  return errors;
}

export const hasErrors = (errors: object) => Object.keys(errors).length > 0;

/** StrivePay addresses are refused at public sign-up; only an administrator can give one to a customer. */
export function isStrivePayAddress(email: string) {
  return email.trim().toLowerCase().split("@")[1]?.includes("strivepay") ?? false;
}

export function buildRequest(type: AccountType, company: CompanyDraft, customer: CustomerDraft) {
  return {
    email: customer.email.trim().toLowerCase(),
    givenName: squash(customer.givenName),
    familyName: squash(customer.familyName),
    country: customer.country.toUpperCase(),
    phoneE164: normalizePhone(customer.phone) || null,
    accountType: type,
    business: type === "BUSINESS"
      ? { legalName: squash(company.legalName), registrationNumber: squash(company.registrationNumber), country: company.country.toUpperCase() }
      : null,
  };
}

export function failureMessage(status: number, data: { title?: string; detail?: string } | null) {
  if (status === 409) return "An account already exists for this email address.";
  return data?.detail ?? data?.title ?? "Could not create the customer.";
}
