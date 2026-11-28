import Link from "next/link";
import { marketing } from "@/config/marketing";
import { PRIVACY_NOTICE_VERSION } from "@/lib/privacy";

/** The privacy notice text. One copy, shown on the /privacy page and in the settings dialog. */
export function PrivacyContent() {
  return (
    <>
      <p className="text-[13px] text-muted">Notice version {PRIVACY_NOTICE_VERSION} · Effective 28 November 2026</p>
      <p>This notice explains how Lirava processes digital personal data when you create an account or use the Lirava legal research workspace. It is a product notice and should be reviewed against your deployment, vendors, and agreements before launch.</p>

      <h2>Data we process</h2>
      <ul>
        <li><strong>Account data:</strong> name, work email, password hash, role, and session/security records.</li>
        <li><strong>Workspace data:</strong> chats, matter details, notes, uploaded documents, extracted text, case knowledge trees, citations, and generated artifacts that you or your firm provide.</li>
        <li><strong>Service data:</strong> browser/device and request information needed for security, abuse prevention, reliability, and support.</li>
        <li><strong>Connected services:</strong> data from a connector only when your administrator enables it and you use that connector.</li>
      </ul>

      <h2>Why we use it</h2>
      <p>We use this data to create and secure accounts, provide the legal AI workspace and matter features you request, answer questions using the selected workspace context, prevent abuse, troubleshoot the service, communicate about support, and comply with applicable law. We do not sell personal data. Any processors, model providers, hosting regions, or connected services used by a particular deployment must be listed in that deployment&apos;s vendor and transfer disclosures.</p>

      <h2>Your choices and rights</h2>
      <p>You can update your profile, export available chats from <Link href="/settings" className="underline underline-offset-2">Settings → Data controls</Link>, and delete general chats there. You may ask for access, correction, erasure, withdrawal of consent where consent is the basis, or information about a grievance by emailing <a href={`mailto:${marketing.contactEmail}`} className="underline underline-offset-2">{marketing.contactEmail}</a>. We will verify the requester and respond within the period required by applicable law.</p>

      <h2>Retention and deletion</h2>
      <p>We retain account and workspace data for as long as the account and firm workspace are active, then delete or de-identify it according to the deployment&apos;s documented retention schedule. We may retain limited records where necessary for security, dispute resolution, accounting, or a legal obligation. Your firm administrator may control matter retention and may be the appropriate contact for workspace material.</p>

      <h2>Workspace material</h2>
      <p>Only upload material that your firm is authorised to process. You remain responsible for client confidentiality, professional obligations, access permissions, and choosing a deployment whose processors and transfer arrangements meet those obligations.</p>

      <h2>Children</h2>
      <p>Lirava is a professional service and is not directed to children. Do not create an account or upload children&apos;s data unless your organisation has a lawful, documented basis and the required safeguards.</p>

      <h2>Security and changes</h2>
      <p>Lirava uses access controls, authenticated sessions, rate limits, and audit-oriented service logging. No internet service is risk-free, so keep credentials private and report suspected incidents promptly to your administrator and <a href={`mailto:${marketing.contactEmail}`} className="underline underline-offset-2">{marketing.contactEmail}</a>. We will publish a new notice version when the purposes or data categories materially change.</p>

      <h2>Contact and grievance</h2>
      <p>For privacy questions or a grievance, contact <a href={`mailto:${marketing.contactEmail}`} className="underline underline-offset-2">{marketing.contactEmail}</a>. For firm-managed workspaces, you may also contact your organisation&apos;s privacy or grievance officer.</p>
    </>
  );
}
