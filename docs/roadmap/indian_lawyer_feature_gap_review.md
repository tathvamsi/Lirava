# Lirava: Indian Advocate Feature-Gap Review

**Prepared:** 17 December 2026  
**Scope:** Source-code review of the current Lirava web app, API, and admin app in this workspace. This is a product/workflow review from an Indian litigation-practice perspective, not legal advice or a claim that every advocate needs every item.

## Executive summary

Lirava already has a useful matter-centered research workspace: lawyers can upload matter papers, get extracted page references, build a case map of facts/issues/law/arguments, draft and research arguments, chat across matter documents, save notes and draft artifacts, and export documents. The main gap is the operational layer around a live Indian practice: reliable court and deadline tracking, current and broad primary legal sources, court-specific filing workflows, and safe collaboration across a firm and its clients.

The highest-value next steps are:

1. Make legal research coverage, source provenance, and citation treatment trustworthy and current for the jurisdictions and courts Lirava claims to support.
2. Build a real docket: hearings, limitation/procedural deadlines, tasks, reminders, and court-status updates with a clear human verification step.
3. Add firm workspaces with matter-level permissions, assignment, internal review, and an auditable activity history.
4. Turn draft export into a court-filing workflow with templates, annexures, pagination, document versions, and review/approval.
5. Add client intake and communication, plus practice administration such as time recording and billing.

## What is already present

- **Matter workspace:** case intake, client/court fields, matter status/stage, one next date, notes, matter chats, documents, and a case timeline.
- **Paper analysis:** document extraction and page-based references; inferred parties, chronology, facts, claims, and next hearing; lawyers can correct document types and select which side they represent.
- **Case map:** editable and proposed case nodes for parties, facts, allegations, events, issues, law, arguments, evidence, and questions; links can express support, contradiction, or citation.
- **Research and drafting:** AI-assisted argument drafting and legal research, chat against matter materials, source links, citation checks, and saved draft artifacts with Word/PDF export.
- **Personal productivity:** notes, knowledge collections, chat search/pin/archive, custom assistants, automations, and chat export.
- **Admin controls:** corpus ingestion/status, model and infrastructure controls, answer feedback, users, analytics, and admin audit records.

These are real foundations. The suggestions below build on them rather than treating Lirava as an empty case-management system.

## Prioritized missing or incomplete capabilities

### P0 — Trust and daily case control

1. **A maintained, court-aware Indian law library**
   - **Gap:** The checked-in seed corpus is a starter collection (the API README identifies nine landmark precedent summaries). The standard answer-retrieval path uses loaded provisions, case summaries, and configured vectors; full-text Supreme Court judgment search exists separately and is not wired into the standard RAG path. The deployment can therefore have much narrower coverage than an advocate expects.
   - **Needed:** Curated primary sources for the supported Acts, Rules, amendments, notifications, Supreme Court and relevant High Court/tribunal decisions, with court, date, citation, paragraph, source URL/publication, effective date, and ingestion/update status. Give each deployment a visible coverage matrix and last-updated date.
   - **Acceptance signal:** A lawyer can see which source text supports an answer, its version/date, and what courts/date ranges are not covered; a corpus owner can detect stale or failed updates.

2. **Citation treatment and authority status**
   - **Gap:** Current checks can find a citation in the loaded library, but “found” does not establish that the authority supports the proposition or remains good law. Missing citations are unverified. Known reporter and High Court citation gaps are documented.
   - **Needed:** Link each proposition to the exact judgment paragraph and official/authoritative source; show treatment history where reliable data exists (followed, distinguished, overruled, reversed, etc.), bench/date/court, and a clear “not checked” state. Add a prominent human verification step before reuse in a filing.
   - **Acceptance signal:** Never present a database match as proof of precedential force or proposition support; preserve an audit trail of what source and version were checked.

3. **Deadline and limitation docket**
   - **Gap:** A matter can store one `nextDate`, and intake can record key dates and a deadline. I found no rule-based limitation or procedural deadline calculator, full deadline register, holiday calendar, or escalation workflow. Scheduled prompts are available, but they are not a legal deadline engine.
   - **Needed:** Multiple hearing, filing, limitation, compliance, and client-response dates; calculation inputs and legal basis; court/jurisdiction holidays; configurable buffers; responsible lawyer/staff; reminders and escalation; calendar view and export. Every computed date must show its assumptions and require lawyer confirmation.
   - **Acceptance signal:** No silently inferred deadline; show trigger event, applicable rule/source version, excluded days/holidays, calculation, reviewer, and change history.

4. **Court diary and case-status tracking**
   - **Gap:** Matters store a court label and an optional next date, and document analysis may infer a next hearing. There is no verified case number/CNR model, court/bench/stage history, cause-list workflow, or eCourts order/status sync visible in the reviewed app/API.
   - **Needed:** Court hierarchy and case identifiers, parties as recorded by court, filing/registration number, bench/judge, stage, listing purpose, order dates, next listing, source links, cause-list watch, and change alerts. Support manual correction and clearly mark source freshness and failed syncs.
   - **Acceptance signal:** A docket entry can be traced to a manually entered record or a time-stamped court source; stale data is labeled.

5. **Law-firm workspace and matter permissions**
   - **Gap:** The primary matter and chat APIs scope records to the signed-in user. The product’s Security page says firm-member roles and matter-level sharing are not currently provided. There is no safe team workflow for a partner, associate, clerk, and client to work on the same file.
   - **Needed:** Firm/ chambers tenancy; roles and matter-level access; assignment and delegation; private/privileged areas; internal comments; conflict-safe access; join/leave and offboarding; admin-configurable retention; and audit of viewing, download, edits, exports, sharing, and deletion. Existing organization concepts in a schema should not be treated as delivered collaboration until enforced end to end.
   - **Acceptance signal:** Every matter and file has an explicit access policy that is tested across roles and organizations; access changes and exports are reviewable.

### P1 — Filing, evidence, and client workflow

6. **Court-ready drafting and filing bundles**
   - **Gap:** Lirava can save drafts and export Word/PDF, but the reviewed app does not provide a complete court- and jurisdiction-specific filing/bundle workflow.
   - **Needed:** Verified templates for common pleadings and applications by court, case type, and language; cause-title fields; configurable margins, fonts, spacing, and page numbering; paragraph/annexure references; automatic index/list of dates; bookmarks; exhibit/annexure labels; bundle assembly; and a final filing checklist. Keep a distinction between generated draft and lawyer-approved filing copy.
   - **Acceptance signal:** A lawyer can create a versioned, reviewable bundle without manually rebuilding the index and page references after every edit.

7. **Document versions, redlines, and review approvals**
   - **Gap:** Draft artifacts can be edited and saved; matter events include checkpoints, but no reliable version history, document comparison/redline, reviewer assignment, or approval record was found in the reviewed flow.
   - **Needed:** Named versions, author/time, compare changes, comments, tracked edits, reviewer sign-off, and a locked final copy with export history. Preserve the source draft and never overwrite approved work silently.

8. **Filing and registry defect tracking**
   - **Gap:** There is no structured workflow for filing preparation, e-filing submission, scrutiny objections/defects, cure dates, re-submission, service, or proof of filing/service.
   - **Needed:** Filing checklist per court and case type; document readiness checks; submission reference and receipt; defect list with owner and cure deadline; service/notice tracking; and status history. Keep portal automation optional and record the source and time of any imported status.

9. **Evidence and record-of-proceedings management**
   - **Gap:** The case map supports evidence nodes and links, and uploaded files can be read. I did not find a structured evidence register or bundle chain tying exhibit numbers, source originals, versions, custody/receipt, objections, and hearing use together.
   - **Needed:** Evidence register; exhibit/annexure IDs; original versus working copy; source and received date; hash/version; page/paragraph links; redaction status; privilege/confidentiality labels; objections/admissibility notes; and bundle references. Provide provenance rather than implying legal admissibility.

10. **Client intake and secure client portal**
    - **Gap:** Handover intake captures a short brief, case type, opposing party, dates, outcome, and urgency, but there is no client account/portal or matter-scoped client communication and document exchange in the reviewed product.
    - **Needed:** Secure intake forms; identity/contact records; conflict-check inputs; engagement/consent records; document requests; client-facing updates; questions and approvals; and controlled sharing with expiry/revocation. Make clear which communications are internal and which are visible to the client.

11. **Conflict checks and party directory**
    - **Gap:** Parties can be extracted into a matter case file, but I found no cross-matter party/alias directory or conflict-search workflow before accepting a matter.
    - **Needed:** Searchable clients, adverse parties, related entities, aliases, counsel, witnesses, and prior engagements; exact/fuzzy matching; conflict notes restricted to authorized staff; and a documented clearance decision. This should support, not replace, the firm’s conflict process.

12. **Legal-language and scan handling for Indian records**
    - **Gap:** Document language preferences and some Indic-language support exist, but dependable end-to-end OCR and bilingual legal workflows are not demonstrated as universal capabilities. The API docs note scan/OCR and format support depend on configured services; scanned statute uploads may need OCR before ingestion.
    - **Needed:** Reliable OCR for common scripts and mixed-language/scanned PDFs; preserve page alignment and original image; show OCR confidence and low-confidence passages; search across transliteration/variants; side-by-side original and translation; and citation/number preservation. Keep human correction available.

### P2 — Practice administration and connected workflow

13. **Tasks, delegation, and hearing preparation**
    - **Gap:** Matter events/checkpoints and scheduled prompts exist, but no general task register with owner, due date, dependencies, completion evidence, and team workload was identified.
    - **Needed:** Assignable tasks linked to a matter, hearing, document, or client request; daily cause-list preparation; hearing notes and follow-up tasks; recurring obligations; overdue alerts; and workload views for a chambers/firm.

14. **Time recording, fee estimates, and client billing**
    - **Gap:** The API has plan/subscription billing for the Lirava product, not a lawyer’s client billing workflow. I found no time entries, fee estimates, invoices, receipts, payment status, or matter-level cost ledger in the lawyer workspace.
    - **Needed:** Configurable billing models, time and expense entries, estimates/fee notes, invoices and receipts, payment tracking, tax fields where applicable, write-offs, and exports to accounting tools. Keep client billing data private to authorized firm roles.

15. **Practice-focused calendar and communication integrations**
    - **Gap:** Generic connectors and automations exist, but I did not find a first-class lawyer’s calendar/cause-list workflow or matter-aware email correspondence register.
    - **Needed:** Calendar sync with explicit time zone and ownership; hearing/task reminders; email-to-matter filing; communication history; and optional integrations with systems lawyers actually use. Preserve consent, access controls, and a clear source for synced records.

16. **Matter reporting and portfolio view**
    - **Gap:** The app has matter lists and admin analytics, but no firm-facing dashboard for upcoming hearings, urgent deadlines, unresolved defects, client follow-ups, work allocation, or matters without a next action.
    - **Needed:** User-configurable daily/weekly docket, overdue and unassigned work, matter stage, time/cost summaries, and reports exportable for firm operations. Avoid exposing privileged content in broad reports.

17. **Retention, legal hold, and firm data administration**
    - **Gap:** Users can export chats and manage some personal data, and the privacy notice says retention is deployment-specific. I found no firm-admin retention policy, legal hold, matter closure/archival policy, or administrator-controlled full matter export in the user-facing workflow.
    - **Needed:** Firm-level retention schedules, matter closure and reopening, legal hold, deletion approval, full matter export, backup/restore procedures, and a clear record of who changed or approved data handling. Confirm deployment-specific requirements with counsel and clients.

## Suggested delivery order

1. **Foundation:** firm tenant/permission model, source-coverage dashboard, source provenance, and legal research limitations surfaced in-product.
2. **Daily docket:** hearing register, deadline/task engine with lawyer-confirmed calculations, notifications, and matter activity history.
3. **Court workflow:** verified case identifiers, status/cause-list/order updates, filing checklist, defect/service tracking.
4. **Drafting and evidence:** court-specific templates, version compare/review, annexure and evidence bundles.
5. **Chambers operations:** client portal, conflict checks, staff assignment, billing, and reporting.

## Code areas reviewed

- Web app routes and screens: `Lirava/src/app/`, especially `/matters`, `/matters/[id]`, `/matters/[id]/documents`, `/notes`, `/artifacts`, and settings.
- Matter API and data shape: `lirava-api/src/routes/matters.routes.ts` and `lirava-api/src/services/repo/index.ts`.
- Case analysis and map: `lirava-api/src/services/casefile/`, `lirava-api/src/services/casebrain/`, and `Lirava/src/components/matters/`.
- Legal retrieval/citation: `lirava-api/src/services/legal/rag.ts`, `lirava-api/src/services/legal/judgments.ts`, `lirava-api/src/services/legal/corpus-seeder.ts`, `lirava-api/src/services/library/verify.ts`, and `lirava-api/src/services/citation/verifier.ts`.
- Existing coverage and team-access limits: `Lirava/src/app/legal-coverage/page.tsx`, `Lirava/src/app/security/page.tsx`, and `lirava-api/README.md`.

This is a source review of the checked-out code, not a live production audit. An external connector, customer-specific deployment, or unpublished workflow may exist outside this workspace; validate with practising advocates in the target courts before using this as a final roadmap.
