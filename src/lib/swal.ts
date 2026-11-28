"use client";

const SWAL_CLASSES = {
  container: "strivepay-swal-container",
  popup: "strivepay-swal",
  icon: "strivepay-swal-icon",
  title: "strivepay-swal-title",
  htmlContainer: "strivepay-swal-copy",
  actions: "strivepay-swal-actions",
  confirmButton: "access-primary-button strivepay-swal-confirm",
  cancelButton: "soft-button",
  closeButton: "floating-close-button strivepay-swal-close",
  input: "strivepay-swal-input",
};

async function swal() {
  const { default: Swal } = await import("sweetalert2");
  return Swal;
}

function pauseOpenDialogs() {
  if (typeof document === "undefined") return [] as HTMLDialogElement[];
  const opened = [...document.querySelectorAll("dialog")].filter((dialog): dialog is HTMLDialogElement => dialog instanceof HTMLDialogElement && dialog.open);
  for (const dialog of opened) {
    dialog.setAttribute("data-swal-paused", "true");
    dialog.close();
  }
  return opened;
}

function resumeDialogs(dialogs: HTMLDialogElement[]) {
  for (const dialog of dialogs) {
    dialog.removeAttribute("data-swal-paused");
    if (dialog.isConnected && !dialog.open) dialog.showModal();
  }
}

async function fire(options: Record<string, unknown>) {
  const paused = pauseOpenDialogs();
  try {
    const Swal = await swal();
    return await Swal.fire(options);
  } finally {
    resumeDialogs(paused);
  }
}

export async function confirmAction({
  title,
  text,
  confirmLabel = "Continue",
  tone = "warning",
  showCancelButton = true,
}: {
  title: string;
  text: string;
  confirmLabel?: string;
  tone?: "success" | "warning" | "danger" | "info";
  showCancelButton?: boolean;
}) {
  const result = await fire({
    icon: tone === "danger" ? "error" : tone === "success" ? "success" : tone === "info" ? "info" : "warning",
    title,
    text,
    confirmButtonText: confirmLabel,
    showCancelButton,
    cancelButtonText: "Cancel",
    showCloseButton: true,
    closeButtonHtml: "&times;",
    buttonsStyling: false,
    heightAuto: false,
    reverseButtons: true,
    customClass: SWAL_CLASSES,
  });
  return result.isConfirmed;
}

export async function promptReason({
  title,
  text,
  confirmLabel = "Confirm",
}: {
  title: string;
  text: string;
  confirmLabel?: string;
}) {
  const result = await fire({
    icon: "warning",
    title,
    text,
    input: "textarea",
    inputPlaceholder: "Why is this change being made?",
    inputAttributes: { "aria-label": "Reason" },
    confirmButtonText: confirmLabel,
    showCancelButton: false,
    showCloseButton: true,
    closeButtonHtml: "&times;",
    buttonsStyling: false,
    heightAuto: false,
    reverseButtons: true,
    customClass: SWAL_CLASSES,
    inputValidator: (value: string) => value.trim() ? undefined : "Enter a reason for the audit trail",
  });
  if (!result.isConfirmed) return null;
  const reason = String(result.value ?? "").trim();
  return reason || null;
}

export async function notifySuccess(title: string, text?: string) {
  await fire({
    icon: "success",
    title,
    text,
    confirmButtonText: "Got it",
    showCloseButton: true,
    closeButtonHtml: "&times;",
    buttonsStyling: false,
    heightAuto: false,
    customClass: SWAL_CLASSES,
  });
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Reason (and, optionally, a typed word and a domain-blocking switch) for a bulk action. Returns null when the
 * admin cancels. The typed word guards destructive actions: the confirm button only works once it is entered.
 */
export async function promptBulkAction({
  title,
  text,
  confirmLabel,
  requireWord,
  offerDomainBlock = false,
}: {
  title: string;
  text: string;
  confirmLabel: string;
  requireWord?: string;
  offerDomainBlock?: boolean;
}): Promise<{ reason: string; blockDomains: boolean } | null> {
  const Swal = await swal();
  const word = requireWord ? `<label class="strivepay-swal-field">Type <strong>${escapeHtml(requireWord)}</strong> to confirm<input id="bulk-word" class="swal2-input" autocomplete="off" /></label>` : "";
  const block = offerDomainBlock ? `<label class="strivepay-swal-check"><input id="bulk-block" type="checkbox" /> Also block these email domains for future sign-ups</label>` : "";
  const paused = pauseOpenDialogs();
  try {
    const result = await Swal.fire({
      icon: "warning",
      title,
      html: `<p>${escapeHtml(text)}</p><textarea id="bulk-reason" class="swal2-textarea" aria-label="Reason" placeholder="Why are these accounts being actioned?"></textarea>${word}${block}`,
      confirmButtonText: confirmLabel,
      showCancelButton: true,
      cancelButtonText: "Cancel",
      showCloseButton: true,
      closeButtonHtml: "&times;",
      buttonsStyling: false,
      heightAuto: false,
      reverseButtons: true,
      customClass: SWAL_CLASSES,
      preConfirm: () => {
        const reason = (document.getElementById("bulk-reason") as HTMLTextAreaElement | null)?.value.trim() ?? "";
        if (reason.length < 5) return Swal.showValidationMessage("Enter a reason of at least 5 characters for the audit trail");
        if (requireWord && (document.getElementById("bulk-word") as HTMLInputElement | null)?.value.trim() !== requireWord) {
          return Swal.showValidationMessage(`Type ${requireWord} exactly to confirm`);
        }
        return { reason, blockDomains: Boolean((document.getElementById("bulk-block") as HTMLInputElement | null)?.checked) };
      },
    });
    return result.isConfirmed ? (result.value as { reason: string; blockDomains: boolean }) : null;
  } finally {
    resumeDialogs(paused);
  }
}

export type NewCustomerInput = { email: string; givenName: string; familyName: string; country: string; phoneE164: string };

/** Form for an administrator to create a customer. Returns null when cancelled. */
export async function promptNewCustomer(): Promise<NewCustomerInput | null> {
  const Swal = await swal();
  const field = (id: string, label: string, attrs = "") => `<label class="strivepay-swal-field">${label}<input id="${id}" class="swal2-input" autocomplete="off" ${attrs} /></label>`;
  const paused = pauseOpenDialogs();
  try {
    const result = await Swal.fire({
      title: "Add customer",
      html: `<p>Creates a personal account and emails the customer a code to choose their password. Any email address is allowed here, including StrivePay addresses.</p>${field("nc-email", "Email address", 'type="email"')}${field("nc-given", "First name")}${field("nc-family", "Last name")}${field("nc-country", "Country (2 letters)", 'maxlength="2" value="NG"')}${field("nc-phone", "Phone (optional, +234…)")}`,
      confirmButtonText: "Create customer",
      showCancelButton: true,
      cancelButtonText: "Cancel",
      showCloseButton: true,
      closeButtonHtml: "&times;",
      buttonsStyling: false,
      heightAuto: false,
      reverseButtons: true,
      customClass: SWAL_CLASSES,
      preConfirm: () => {
        const read = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? "";
        const value = { email: read("nc-email"), givenName: read("nc-given"), familyName: read("nc-family"), country: read("nc-country").toUpperCase(), phoneE164: read("nc-phone") };
        if (!value.email || !value.givenName || !value.familyName) return Swal.showValidationMessage("Email, first name and last name are required");
        if (!/^[A-Z]{2}$/.test(value.country)) return Swal.showValidationMessage("Country must be a two-letter code, for example NG");
        return value;
      },
    });
    return result.isConfirmed ? (result.value as NewCustomerInput) : null;
  } finally {
    resumeDialogs(paused);
  }
}

/** A plain list dialog: a headline and one line per item. */
export async function notifyList(title: string, lines: string[], tone: "success" | "warning" = "success") {
  const items = lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("");
  await fire({
    icon: tone,
    title,
    html: items ? `<ul class="strivepay-swal-list">${items}</ul>` : undefined,
    confirmButtonText: "Got it",
    showCloseButton: true,
    closeButtonHtml: "&times;",
    buttonsStyling: false,
    heightAuto: false,
    customClass: SWAL_CLASSES,
  });
}