"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  IconAlertCircle,
  IconArrowLeft,
  IconArrowRight,
  IconBuildingSkyscraper,
  IconChecklist,
  IconInfoCircle,
  IconMailCheck,
  IconUser,
  IconUserCircle,
  IconUserPlus,
} from "@tabler/icons-react";
import { Stepper, type StepperItem } from "@/components/stepper";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/primitives";
import { adminFetch } from "@/lib/admin-session";
import {
  EMPTY_COMPANY,
  EMPTY_CUSTOMER,
  buildRequest,
  failureMessage,
  hasErrors,
  isStrivePayAddress,
  stepLabel,
  stepsFor,
  validateCompany,
  validateCustomer,
  type AccountType,
  type CompanyDraft,
  type CustomerDraft,
  type Errors,
  type StepKey,
} from "@/lib/new-customer";

type Jurisdiction = { code: string; name: string; individualSupported: boolean; corporateSupported: boolean };
type Created = { customerId: string; email: string; accountType: AccountType };

const STEP_ICONS: Record<StepKey, StepperItem["icon"]> = {
  type: IconUserCircle,
  company: IconBuildingSkyscraper,
  customer: IconUser,
  review: IconChecklist,
};

/** Lets an administrator create a personal or business customer, including one with a StrivePay address. */
export function AddCustomerButton() {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  return (
    <div className="ops-detail-links">
      <Button size="small" variant="primary" onClick={() => { setSession((value) => value + 1); setOpen(true); }}>
        <IconUserPlus size={16} aria-hidden="true" /> Add customer
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add customer"
        description="Create an account on the customer's behalf. They choose their own password."
        size="large"
        className="add-customer-dialog"
      >
        {open ? <AddCustomerFlow key={session} onClose={() => setOpen(false)} /> : null}
      </Modal>
    </div>
  );
}

function useJurisdictions(onLoaded: (list: Jurisdiction[]) => void) {
  const [list, setList] = useState<Jurisdiction[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/jurisdictions", { headers: { Accept: "application/json" } })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok || !Array.isArray(data) || data.length === 0) throw new Error("unavailable");
        return (data as Jurisdiction[]).slice().sort((a, b) => a.name.localeCompare(b.name));
      })
      .then((sorted) => {
        if (cancelled) return;
        setList(sorted);
        onLoaded(sorted);
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [attempt, onLoaded]);
  const reload = useCallback(() => { setFailed(false); setAttempt((value) => value + 1); }, []);
  return { list, failed, reload };
}

function AddCustomerFlow({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [customer, setCustomer] = useState<CustomerDraft>(EMPTY_CUSTOMER);
  const dropUnsupportedCountry = useCallback((loaded: Jurisdiction[]) => {
    setCustomer((current) => (!current.country || loaded.some((item) => item.individualSupported && item.code.toUpperCase() === current.country.toUpperCase()) ? current : { ...current, country: "" }));
  }, []);
  const { list, failed, reload } = useJurisdictions(dropUnsupportedCountry);
  const [type, setType] = useState<AccountType>();
  const [step, setStep] = useState<StepKey>("type");
  const [company, setCompany] = useState<CompanyDraft>(EMPTY_COMPANY);
  const [companyErrors, setCompanyErrors] = useState<Errors<CompanyDraft>>({});
  const [customerErrors, setCustomerErrors] = useState<Errors<CustomerDraft>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Created | null>(null);

  const steps = stepsFor(type);
  const index = Math.max(steps.indexOf(step), 0);
  const items: StepperItem[] = steps.map((key) => ({ key, label: stepLabel(key, type), icon: STEP_ICONS[key] }));
  const residence = useMemo(() => (list ?? []).filter((item) => item.individualSupported), [list]);
  const incorporation = useMemo(() => (list ?? []).filter((item) => item.corporateSupported), [list]);

  function choose(next: AccountType) {
    setType(next);
    setError("");
    setStep(next === "BUSINESS" ? "company" : "customer");
  }

  function back() {
    setError("");
    setStep(steps[Math.max(index - 1, 0)]);
  }

  function next() {
    setError("");
    if (step === "company") {
      const errors = validateCompany(company);
      setCompanyErrors(errors);
      if (!hasErrors(errors)) setStep("customer");
    } else if (step === "customer") {
      const errors = validateCustomer(customer);
      setCustomerErrors(errors);
      if (!hasErrors(errors)) setStep("review");
    }
  }

  async function create() {
    if (!type) return;
    setBusy(true);
    setError("");
    const response = await adminFetch("/api/admin/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildRequest(type, company, customer)),
    });
    setBusy(false);
    const data = await response.json().catch(() => null) as { customerId?: string; email?: string; accountType?: AccountType; title?: string; detail?: string } | null;
    if (!response.ok || !data?.customerId) {
      setError(failureMessage(response.status, data));
      return;
    }
    setCreated({ customerId: data.customerId, email: data.email ?? customer.email.trim().toLowerCase(), accountType: data.accountType ?? type });
    router.refresh();
  }

  function again() {
    setType(undefined);
    setStep("type");
    setCompany(EMPTY_COMPANY);
    setCustomer(EMPTY_CUSTOMER);
    setCompanyErrors({});
    setCustomerErrors({});
    setError("");
    setCreated(null);
  }

  if (created) {
    return (
      <div className="add-customer">
        <Stepper steps={items} current={items.length} complete />
        <div className="add-customer-done">
          <Image src="/illustrations/account-setup-journey-3d.png" alt="" width={160} height={160} />
          <h3>{created.accountType === "BUSINESS" ? "Business customer created" : "Customer created"}</h3>
          <p>
            <IconMailCheck size={18} aria-hidden="true" /> {created.email} was emailed a 6-digit code to choose their password.
            Their email address is marked as verified.
          </p>
          <div className="add-customer-actions center">
            <Button variant="secondary" onClick={again}>Add another</Button>
            <Link className="sp-button primary medium" href={`/customers/${created.customerId}`} onClick={onClose}>View customer</Link>
          </div>
        </div>
      </div>
    );
  }

  const heading = step === "type"
    ? { title: "What kind of customer?", copy: "Choose the account type. A business account also needs the company and its owner." }
    : step === "company"
      ? { title: "Tell us about the company", copy: "Legal details as shown on the registration documents." }
      : step === "customer"
        ? { title: type === "BUSINESS" ? "Who owns the account?" : "Customer details", copy: type === "BUSINESS" ? "The owner signs in and completes identity verification." : "These are used to sign in and to contact the customer." }
        : { title: "Review and create", copy: "Check everything. The customer is emailed straight away." };

  return (
    <div className="add-customer">
      <Stepper steps={items} current={index} />

      <header className="add-customer-heading">
        <span>{step === "type" ? "New customer" : `Step ${index + 1} of ${steps.length}`}</span>
        <h3>{heading.title}</h3>
        <p>{heading.copy}</p>
      </header>

      {step === "type" ? (
        <div className="add-customer-types" role="group" aria-label="Account type">
          <TypeOption title="Personal account" description="An individual who buys, sells and moves money for themselves." image="/illustrations/account-personal-3d.png" selected={type === "PERSONAL"} onClick={() => choose("PERSONAL")} />
          <TypeOption title="Business account" description="A company that manages money, teammates and transactions." image="/illustrations/account-business-3d.png" selected={type === "BUSINESS"} onClick={() => choose("BUSINESS")} />
        </div>
      ) : null}

      {failed && step !== "type" ? (
        <div className="error-box" role="alert">
          We couldn&apos;t load the supported countries.{" "}
          <button type="button" className="add-customer-link" onClick={() => void reload()}>Try again</button>
        </div>
      ) : null}

      {step === "company" ? (
        <div className="add-customer-grid">
          <Field id="ac-legal-name" label="Legal company name" error={companyErrors.legalName} wide>
            <input id="ac-legal-name" autoComplete="off" placeholder="As shown on the registration documents" value={company.legalName} onChange={(event) => setCompany({ ...company, legalName: event.target.value })} aria-invalid={Boolean(companyErrors.legalName)} />
          </Field>
          <Field id="ac-reg-number" label="Registration number" error={companyErrors.registrationNumber}>
            <input id="ac-reg-number" autoComplete="off" placeholder="e.g. RC-1234567" value={company.registrationNumber} onChange={(event) => setCompany({ ...company, registrationNumber: event.target.value })} aria-invalid={Boolean(companyErrors.registrationNumber)} />
          </Field>
          <Field id="ac-inc-country" label="Country of incorporation" error={companyErrors.country}>
            <CountrySelect id="ac-inc-country" value={company.country} options={incorporation} loading={!list && !failed} onChange={(country) => setCompany({ ...company, country })} invalid={Boolean(companyErrors.country)} />
          </Field>
        </div>
      ) : null}

      {step === "customer" ? (
        <div className="add-customer-grid">
          <Field id="ac-given" label="First name" error={customerErrors.givenName}>
            <input id="ac-given" autoComplete="off" value={customer.givenName} onChange={(event) => setCustomer({ ...customer, givenName: event.target.value })} aria-invalid={Boolean(customerErrors.givenName)} />
          </Field>
          <Field id="ac-family" label="Last name" error={customerErrors.familyName}>
            <input id="ac-family" autoComplete="off" value={customer.familyName} onChange={(event) => setCustomer({ ...customer, familyName: event.target.value })} aria-invalid={Boolean(customerErrors.familyName)} />
          </Field>
          <Field id="ac-email" label={type === "BUSINESS" ? "Work email address" : "Email address"} error={customerErrors.email} wide>
            <input id="ac-email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="off" placeholder="name@company.com" value={customer.email} onChange={(event) => setCustomer({ ...customer, email: event.target.value })} aria-invalid={Boolean(customerErrors.email)} />
          </Field>
          {isStrivePayAddress(customer.email) ? (
            <p className="add-customer-note wide" role="note"><IconInfoCircle size={18} aria-hidden="true" /> This is a StrivePay address. Customers can&apos;t sign up with one themselves; only an administrator can add it.</p>
          ) : null}
          <Field id="ac-country" label="Country of residence" error={customerErrors.country}>
            <CountrySelect id="ac-country" value={customer.country} options={residence} loading={!list && !failed} onChange={(country) => setCustomer({ ...customer, country })} invalid={Boolean(customerErrors.country)} />
          </Field>
          <Field id="ac-phone" label="Phone (optional)" error={customerErrors.phone} hint="International format, e.g. +2348012345678">
            <input id="ac-phone" type="tel" inputMode="tel" autoComplete="off" value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} aria-invalid={Boolean(customerErrors.phone)} />
          </Field>
        </div>
      ) : null}

      {step === "review" && type ? (
        <div className="add-customer-review">
          <dl>
            <Row label="Account type" value={type === "BUSINESS" ? "Business" : "Personal"} />
            {type === "BUSINESS" ? (
              <>
                <Row label="Company" value={company.legalName.replace(/\s+/g, " ").trim()} />
                <Row label="Registration number" value={company.registrationNumber.trim()} />
                <Row label="Incorporated in" value={countryName(incorporation, company.country)} />
              </>
            ) : null}
            <Row label={type === "BUSINESS" ? "Owner" : "Name"} value={`${customer.givenName.trim()} ${customer.familyName.trim()}`.replace(/\s+/g, " ")} />
            <Row label="Email" value={customer.email.trim().toLowerCase()} />
            <Row label="Country of residence" value={countryName(residence, customer.country)} />
            <Row label="Phone" value={customer.phone.trim() || "Not provided"} />
          </dl>
          <p className="add-customer-note"><IconMailCheck size={18} aria-hidden="true" /> We email a 6-digit code so the customer can choose their password. The email address is marked as verified because you are adding it.</p>
          {isStrivePayAddress(customer.email) ? (
            <p className="add-customer-note" role="note"><IconInfoCircle size={18} aria-hidden="true" /> This is a StrivePay address, which only administrators can add.</p>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="error-box" role="alert"><IconAlertCircle size={18} aria-hidden="true" /> {error}</p> : null}

      {step !== "type" ? (
        <div className="add-customer-actions">
          <Button variant="secondary" onClick={back} disabled={busy}><IconArrowLeft size={16} aria-hidden="true" /> Back</Button>
          {step === "review"
            ? <Button onClick={() => void create()} loading={busy}><IconUserPlus size={16} aria-hidden="true" /> Create customer</Button>
            : <Button onClick={next}>Continue <IconArrowRight size={16} aria-hidden="true" /></Button>}
        </div>
      ) : null}
    </div>
  );
}

function TypeOption({ title, description, image, selected, onClick }: { title: string; description: string; image: string; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`add-customer-type${selected ? " selected" : ""}`} aria-pressed={selected} onClick={onClick}>
      <Image src={image} alt="" width={128} height={128} />
      <span><strong>{title}</strong><small>{description}</small></span>
      <IconArrowRight size={20} aria-hidden="true" />
    </button>
  );
}

function Field({ id, label, error, hint, wide = false, children }: { id: string; label: string; error?: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`sp-field add-customer-field${wide ? " wide" : ""}${error ? " invalid" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? <small className="add-customer-error" role="alert">{error}</small> : hint ? <small>{hint}</small> : null}
    </div>
  );
}

function CountrySelect({ id, value, options, loading, onChange, invalid }: { id: string; value: string; options: Jurisdiction[]; loading: boolean; onChange: (code: string) => void; invalid: boolean }) {
  return (
    <select id={id} value={value} disabled={loading} aria-invalid={invalid} onChange={(event) => onChange(event.target.value)}>
      <option value="">{loading ? "Loading countries..." : "Choose a country"}</option>
      {options.map((item) => <option key={item.code} value={item.code.toUpperCase()}>{item.name}</option>)}
    </select>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}

function countryName(options: Jurisdiction[], code: string) {
  return options.find((item) => item.code.toUpperCase() === code.toUpperCase())?.name ?? code.toUpperCase();
}
