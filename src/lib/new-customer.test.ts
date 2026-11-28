import { describe, expect, it } from "vitest";
import {
  EMPTY_COMPANY,
  EMPTY_CUSTOMER,
  buildRequest,
  failureMessage,
  hasErrors,
  isStrivePayAddress,
  normalizePhone,
  stepLabel,
  stepsFor,
  validateCompany,
  validateCustomer,
} from "./new-customer";

const customer = { givenName: "Ada", familyName: "Okafor", email: "ada@gmail.com", country: "NG", phone: "" };
const company = { legalName: "Aurora Ledger Ltd", registrationNumber: "RC-123456", country: "NG" };

describe("steps", () => {
  it("adds a company step only for business accounts", () => {
    expect(stepsFor(undefined)).toEqual(["type", "customer", "review"]);
    expect(stepsFor("PERSONAL")).toEqual(["type", "customer", "review"]);
    expect(stepsFor("BUSINESS")).toEqual(["type", "company", "customer", "review"]);
  });

  it("calls the person step the owner for business accounts", () => {
    expect(stepLabel("customer", "BUSINESS")).toBe("Owner");
    expect(stepLabel("customer", "PERSONAL")).toBe("Customer");
    expect(stepLabel("company", "BUSINESS")).toBe("Company");
  });
});

describe("validateCustomer", () => {
  it("accepts a normal customer, with or without a phone", () => {
    expect(hasErrors(validateCustomer(customer))).toBe(false);
    expect(hasErrors(validateCustomer({ ...customer, phone: "+234 801 234 5678" }))).toBe(false);
    expect(hasErrors(validateCustomer({ ...customer, givenName: "Zoë", familyName: "O'Brien-Smith" }))).toBe(false);
  });

  it("rejects the kinds of input that reached the database before", () => {
    for (const email of ["not-an-email", "two@@example.net", "spaces in@example.net", "a@b", "@strivepay.io", ""]) {
      expect(validateCustomer({ ...customer, email }).email, email).toBeTruthy();
    }
    expect(validateCustomer({ ...customer, givenName: "<script>alert(1)</script>" }).givenName).toBeTruthy();
    expect(validateCustomer({ ...customer, familyName: "${jndi:ldap://x}" }).familyName).toBeTruthy();
    expect(validateCustomer({ ...customer, givenName: "  " }).givenName).toBeTruthy();
    expect(validateCustomer({ ...customer, givenName: "A".repeat(61) }).givenName).toBeTruthy();
    expect(validateCustomer({ ...customer, phone: "0801234" }).phone).toBeTruthy();
    expect(validateCustomer({ ...customer, country: "" }).country).toBeTruthy();
  });

  it("allows StrivePay addresses, which only admins may add", () => {
    expect(hasErrors(validateCustomer({ ...customer, email: "Staff.Tester@StrivePay.io" }))).toBe(false);
    expect(isStrivePayAddress("Staff.Tester@StrivePay.io")).toBe(true);
    expect(isStrivePayAddress("ada@gmail.com")).toBe(false);
    expect(isStrivePayAddress("nobody")).toBe(false);
  });
});

describe("validateCompany", () => {
  it("accepts a normal company and rejects markup and missing fields", () => {
    expect(hasErrors(validateCompany(company))).toBe(false);
    expect(hasErrors(validateCompany({ legalName: "Smith & Sons (Nigeria) Ltd.", registrationNumber: "BN 20/2023", country: "NG" }))).toBe(false);
    expect(validateCompany({ ...company, legalName: "<img src=x>" }).legalName).toBeTruthy();
    expect(validateCompany({ ...company, legalName: "" }).legalName).toBeTruthy();
    expect(validateCompany({ ...company, registrationNumber: "'; DROP TABLE" }).registrationNumber).toBeTruthy();
    expect(validateCompany({ ...company, registrationNumber: "" }).registrationNumber).toBeTruthy();
    expect(validateCompany({ ...company, country: "" }).country).toBeTruthy();
  });
});

describe("buildRequest", () => {
  it("normalises the personal request", () => {
    expect(buildRequest("PERSONAL", EMPTY_COMPANY, { ...customer, email: "  Ada@Gmail.COM ", givenName: " Ada  Lovelace ", phone: "+234 (801) 234-5678", country: "ng" })).toEqual({
      email: "ada@gmail.com",
      givenName: "Ada Lovelace",
      familyName: "Okafor",
      country: "NG",
      phoneE164: "+2348012345678",
      accountType: "PERSONAL",
      business: null,
    });
  });

  it("includes the company for business accounts and leaves the phone null when blank", () => {
    const request = buildRequest("BUSINESS", { ...company, country: "ng" }, EMPTY_CUSTOMER);
    expect(request.business).toEqual({ legalName: "Aurora Ledger Ltd", registrationNumber: "RC-123456", country: "NG" });
    expect(request.phoneE164).toBeNull();
    expect(normalizePhone("+44 7911 123456")).toBe("+447911123456");
  });
});

describe("failureMessage", () => {
  it("explains duplicates and otherwise passes the API's message through", () => {
    expect(failureMessage(409, { detail: "An account already exists for this email address" })).toBe("An account already exists for this email address.");
    expect(failureMessage(400, { detail: "Enter a valid email address" })).toBe("Enter a valid email address");
    expect(failureMessage(500, null)).toBe("Could not create the customer.");
  });
});
