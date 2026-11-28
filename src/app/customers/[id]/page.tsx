import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IconBuilding, IconId, IconChartBar, IconShieldCheck, IconUsers } from "@tabler/icons-react";
import {
  OpsDetailFacts,
  OpsDetailSection,
  OpsDetailShell,
  OpsDetailSummary,
  OpsDetailTitle,
} from "@/components/ops-detail-shell";
import { AccountStatusManager } from "@/components/account-status-manager";
import { OpsShell } from "@/components/ops-shell";
import { DataTable, TablePerson } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/primitives";
import { EmptyState } from "@/components/ui/status-state";
import { PERMISSIONS } from "@/lib/admin-access";
import { loadList } from "@/lib/admin-load";
import { adminBackend, requireAdmin } from "@/lib/admin-session.server";
import { responseBody } from "@/lib/backend";
import { asRecord, formatInstant, initials, text, toneForStatus } from "@/lib/values";

export const metadata: Metadata = { title: "Customer" };

function networkFlags(origin: Record<string, unknown>) {
  const flags = [
    origin.tor === true ? "Tor" : "",
    origin.proxy === true ? "Proxy / VPN" : "",
    origin.anonymous === true ? "Anonymous" : "",
    origin.datacenter === true ? "Data centre" : "",
    origin.threat === true ? "Known threat" : "",
  ].filter(Boolean);
  if (flags.length > 0) return flags.join(", ");
  return origin.tor == null && origin.proxy == null ? "Not checked" : "None detected";
}

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { token, principal } = await requireAdmin(PERMISSIONS.customersView, `/customers/${id}`);
  const response = await adminBackend(token, `/v1/admin/customers/${id}`);
  if (response.status === 400 || response.status === 404) notFound();
  if (!response.ok) {
    return (
      <OpsShell principal={principal} eyebrow="Party directory" title="Customer" copy={id}>
        <EmptyState title="Customer unavailable" description="This customer could not be loaded. Refresh and try again." />
      </OpsShell>
    );
  }
  const row = asRecord(await responseBody(response));
  const name = text(row, "name");
  const partyType = text(row, "party_type", "partyType").toUpperCase();
  const isOrg = partyType === "ORGANIZATION";
  const email = text(row, "email");
  const ownerEmail = text(row, "owner_email", "ownerEmail");
  const ownerName = text(row, "owner_name", "ownerName");
  const ownerId = text(row, "owner_party_id", "ownerPartyId");
  const status = text(row, "status");
  const title = name === "—" ? "Customer" : name;
  const contactLabel = isOrg ? "Owner email" : "Email";
  const contactValue = isOrg
    ? (ownerEmail !== "—" ? ownerEmail : email)
    : email;
  const pageCopy = isOrg
    ? (contactValue !== "—" ? `Owner · ${contactValue}` : "Organization account")
    : email;

  const membersResponse = isOrg
    ? await adminBackend(token, `/v1/admin/customers/${id}/members`)
    : null;
  const membersLoad = membersResponse ? await loadList(membersResponse) : null;
  const members = membersLoad?.rows ?? [];

  const accountResponse = isOrg ? null : await adminBackend(token, `/v1/admin/customers/${id}/account`);
  const account = accountResponse?.ok ? asRecord(await responseBody(accountResponse)) : null;
  const origin = account && account.registrationOrigin ? asRecord(account.registrationOrigin) : null;
  const targets = Array.isArray(account?.allowedTargets) ? (account?.allowedTargets as unknown[]).filter((value): value is string => typeof value === "string") : [];
  const reopen = asRecord(account?.reopen);
  const history = Array.isArray(account?.history) ? (account?.history as unknown[]).map(asRecord) : [];

  return (
    <OpsShell principal={principal} eyebrow="Party directory" title={title} copy={pageCopy}>
      <OpsDetailShell
        backHref="/customers"
        backLabel="Back to customers"
        headerTitle={(
          <OpsDetailTitle
            icon={<IconBuilding size={20} />}
            title={title}
            status={<Badge tone={toneForStatus(status)} dot>{status}</Badge>}
            subtitle={id}
          />
        )}
        sidebarSummary={(
          <OpsDetailSummary
            items={[
              { label: "Type", value: partyType || "—" },
              { label: "Status", value: status },
              { label: contactLabel, value: contactValue },
              ...(isOrg ? [
                { label: "Owner", value: ownerName },
                { label: "Members", value: text(row, "member_count", "memberCount") },
              ] : []),
              { label: "Onboarding", value: text(row, "onboarding_status", "onboardingStatus") },
            ]}
          />
        )}
        tabs={[
          {
            id: "overview",
            label: "Overview",
            icon: <IconId size={16} />,
            content: (
              <OpsDetailSection title="Profile">
                <OpsDetailFacts
                  items={[
                    { label: "Party id", value: text(row, "id") },
                    { label: "Type", value: partyType || "—" },
                    { label: "Status", value: <Badge tone={toneForStatus(status)} dot>{status}</Badge> },
                    { label: contactLabel, value: contactValue },
                    ...(isOrg ? [
                      {
                        label: "Owner",
                        value: ownerId !== "—" ? (
                          <Link className="ops-link" href={`/customers/${ownerId}`}>
                            {ownerName !== "—" ? ownerName : ownerId.slice(0, 8)}
                            {ownerEmail !== "—" ? ` · ${ownerEmail}` : ""}
                          </Link>
                        ) : "No owner linked",
                      },
                      { label: "Members", value: text(row, "member_count", "memberCount") },
                    ] : [
                      { label: "Phone", value: text(row, "phone_e164", "phoneE164") },
                    ]),
                    { label: "Country", value: text(row, "country_of_residence", "countryOfResidence") },
                    { label: "Registration number", value: text(row, "registration_number", "registrationNumber") },
                    { label: "Onboarding", value: text(row, "onboarding_status", "onboardingStatus") },
                    { label: "Compliance", value: text(row, "compliance_status", "complianceStatus") },
                    { label: "Entity status", value: text(row, "entity_status", "entityStatus") },
                    { label: "Provider entity", value: text(row, "provider_entity_id", "providerEntityId") },
                    { label: "Created", value: formatInstant(row.created_at ?? row.createdAt) },
                    { label: "Updated", value: formatInstant(row.updated_at ?? row.updatedAt) },
                  ]}
                />
              </OpsDetailSection>
            ),
          },
          ...(isOrg ? [{
            id: "members",
            label: "Members",
            icon: <IconUsers size={16} />,
            content: (
              <OpsDetailSection title="Members" kicker="Organization">
                {!membersLoad?.ok ? (
                  <EmptyState compact title="Members unavailable" description={membersLoad?.error || "Members could not be loaded."} />
                ) : (
                  <DataTable
                    columns={[
                      {
                        key: "member",
                        header: "Member",
                        render: (member) => {
                          const memberName = text(member, "name");
                          const memberEmail = text(member, "email");
                          const personId = text(member, "person_party_id", "personPartyId");
                          return (
                            <Link className="ops-link" href={`/customers/${personId}`}>
                              <TablePerson
                                initials={initials(memberName === "—" ? memberEmail : memberName)}
                                title={memberName === "—" ? memberEmail : memberName}
                                subtitle={memberEmail}
                              />
                            </Link>
                          );
                        },
                      },
                      { key: "role", header: "Role", render: (member) => text(member, "role") },
                      {
                        key: "status",
                        header: "Status",
                        render: (member) => <Badge tone={toneForStatus(text(member, "status"))} dot>{text(member, "status")}</Badge>,
                      },
                      { key: "link", header: "Provider link", render: (member) => text(member, "provider_link_status", "providerLinkStatus") },
                      { key: "activated", header: "Activated", render: (member) => formatInstant(member.activated_at ?? member.activatedAt) },
                    ]}
                    rows={members}
                    getKey={(member) => text(member, "membership_id", "membershipId", "person_party_id", "personPartyId")}
                    empty={<EmptyState compact title="No members" description="This organization has no active memberships yet." />}
                  />
                )}
              </OpsDetailSection>
            ),
          }] : []),
          {
            id: "volume",
            label: "Volume",
            icon: <IconChartBar size={16} />,
            content: (
              <OpsDetailSection title="Related volume">
                <OpsDetailFacts
                  items={[
                    {
                      label: "Bakkt managed accounts",
                      value: (
                        <Link className="ops-link" href={`/pay-in-accounts?partyId=${id}`}>
                          {text(row, "bakktManagedAccounts")}
                        </Link>
                      ),
                    },
                    {
                      label: "Bakkt remote accounts",
                      value: (
                        <Link className="ops-link" href={`/destination-accounts?partyId=${id}`}>
                          {text(row, "bakktRemoteAccounts")}
                        </Link>
                      ),
                    },
                    {
                      label: "Bakkt transactions",
                      value: (
                        <Link className="ops-link" href={`/transactions?partyId=${id}&provider=BAKKT`}>
                          {text(row, "bakktTransactions")}
                        </Link>
                      ),
                    },
                    {
                      label: "Quidax transactions",
                      value: (
                        <Link className="ops-link" href={`/transactions?partyId=${id}&provider=QUIDAX`}>
                          {text(row, "quidaxTransactions")}
                        </Link>
                      ),
                    },
                  ]}
                />
                <p className="ops-detail-links">
                  <Link className="ops-link" href={`/transactions?partyId=${id}`}>View transactions</Link>
                  <Link className="ops-link" href={`/pay-in-accounts?partyId=${id}`}>Pay-in accounts</Link>
                  <Link className="ops-link" href={`/destination-accounts?partyId=${id}`}>Destination accounts</Link>
                </p>
              </OpsDetailSection>
            ),
          },
          ...(account?.manageable ? [{
            id: "account",
            label: "Account",
            icon: <IconShieldCheck size={16} />,
            content: (
              <>
              {account?.manageable ? (
                <OpsDetailSection title="Manage account status" kicker="Account">
                  <p>
                    This account is <Badge tone={toneForStatus(status)} dot>{status}</Badge>.
                    {status === "CLOSED" ? " Closing is done by the customer; you can reopen it while the window is open." : " Changes sign the customer out, change how they sign in, and send them an email."}
                  </p>
                  {status === "CLOSED" ? (
                    <p>
                      {reopen.canReopen === true
                        ? `Closed ${formatInstant(reopen.closedAt)}. It can be reopened until ${formatInstant(reopen.deadline)}.`
                        : text(reopen, "blockedReason")}
                    </p>
                  ) : null}
                  {account.canManage === true && targets.length > 0 ? (
                    <AccountStatusManager partyId={id} status={status} targets={targets} />
                  ) : account.canManage !== true ? (
                    <small className="ops-inline-note">You need the customers.manage permission to change account status.</small>
                  ) : null}
                  {history.length > 0 ? (
                    <DataTable
                      columns={[
                        { key: "at", header: "When", render: (event) => formatInstant(event.at) },
                        { key: "change", header: "Change", render: (event) => `${text(event, "from")} → ${text(event, "to")}` },
                        { key: "admin", header: "By", render: (event) => text(event, "admin") },
                        { key: "reason", header: "Reason (internal)", render: (event) => text(event, "reason") },
                        { key: "notified", header: "Emailed", render: (event) => (event.customerNotified === true ? "Yes" : "No") },
                      ]}
                      rows={history}
                      getKey={(event) => `${text(event, "at")}-${text(event, "to")}`}
                      empty={<EmptyState compact title="No changes yet" description="Status changes made here are listed with who made them." />}
                    />
                  ) : null}
                </OpsDetailSection>
              ) : null}
              {account?.manageable ? (
                <OpsDetailSection title="Registration origin" kicker="Account">
                  {origin ? (
                    <OpsDetailFacts
                      items={[
                        { label: "Registered", value: formatInstant(origin.registeredAt) },
                        { label: "Method", value: `${text(origin, "method")} · ${text(origin, "channel")}` },
                        { label: "IP address", value: text(origin, "ipAddress") },
                        { label: "Location", value: [text(origin, "city"), text(origin, "region"), text(origin, "country")].filter((part) => part !== "—").join(", ") || (text(origin, "locationLookup") === "—" ? "—" : `Not resolved (${text(origin, "locationLookup")})`) },
                        { label: "Network flags", value: networkFlags(origin) },
                        { label: "Browser / app client", value: text(origin, "browser") },
                        { label: "Operating system", value: text(origin, "operatingSystem") },
                        { label: "Device", value: [text(origin, "deviceType"), text(origin, "deviceModel")].filter((part) => part !== "—").join(" · ") || "—" },
                        { label: "App version", value: text(origin, "appVersion") },
                        { label: "Device id", value: text(origin, "deviceId") },
                        { label: "Language", value: text(origin, "locale") },
                        { label: "Time zone", value: text(origin, "timezone") },
                        { label: "Signed up on", value: text(origin, "origin") },
                        { label: "Came from", value: text(origin, "referer") },
                        { label: "Forwarded for", value: text(origin, "forwardedFor") },
                        { label: "Client hints", value: text(origin, "clientHints") },
                        { label: "User agent", value: text(origin, "userAgent") },
                      ]}
                    />
                  ) : (
                    <EmptyState compact title="Not recorded" description="This customer registered before sign-up origin was captured." />
                  )}
                </OpsDetailSection>
              ) : null}
              </>
            ),
          }] : []),
        ]}
      />
    </OpsShell>
  );
}
