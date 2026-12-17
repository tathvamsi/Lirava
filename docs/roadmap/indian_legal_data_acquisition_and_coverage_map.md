# Lirava Indian Legal Data Acquisition and Coverage Map

**Prepared:** 17 December 2026  
**Purpose:** A product, engineering, and partnership plan for expanding Lirava's Indian legal research coverage and connecting licensed research sources.  
**Scope note:** This is a technical/commercial planning document, not a legal opinion. Platform terms change; obtain current written permission and legal review before copying, storing, indexing, embedding, or displaying any third-party content.

## 1. Decision summary

Lirava should build a **rights-aware hybrid research system**, not a scraper that copies all research sites into one database.

1. **Create a verified public-source corpus** from authoritative government and court sources where reuse and access are confirmed. Start with legislation and selected Supreme Court judgments, retaining the source file, source URL, version, and verification state.
2. **Negotiate commercial data access** with SCC Online and Manupatra for any content Lirava wants to store, embed, retrieve, show to multiple customers, or use in a commercial AI feature. A lawyer's individual subscription must not be treated as permission for Lirava to ingest or re-host the database.
3. **Ask Indian Kanoon and other research platforms for explicit API or data partnership terms.** Until granted, use links or a documented user-initiated workflow that stays within their terms; do not automate extraction.
4. **Connect court-status and cause-list data through approved interfaces.** Start by requesting official eCourts/Supreme Court integration guidance. Evaluate third-party eCourts data APIs as commercial vendors and verify their provenance, rights, correction process, and service levels.
5. **Keep every answer source-specific.** Search only data the workspace is entitled to use, label official text versus OCR/editorial material, show current coverage and update dates, and link lawyers to the source document.

### Important current-source findings

- SCC OnLine's public general-user licence says the standard licence is for specified research purposes, does not grant ownership, prohibits storing extracts in another retrieval system or transmitting them, and says separate licensing is needed for commercial use/exploitation. This makes a written SCC commercial integration/data licence the right route for an in-product corpus. Review the current agreement and any negotiated addendum before implementation. ([SCC OnLine general-user terms](https://www.scconline.com/TermsForGeneralUser.htm))
- Manupatra's published terms restrict copying/automated monitoring without prior written permission, prohibit combining its data with other software/data, and restrict downloaded data from being stored in another searchable database except as expressly permitted. Ask Manupatra for a product-level API or AI integration licence. ([Manupatra terms](https://www.manupatrafast.in/Regs/Terms.pdf?v=4))
- The Supreme Court of India launched the unified Supreme Court Reports (SCR) platform on **8 May 2025**, merging the prior e-SCR and Digi-SCR platforms. It is an official search and reading source for Supreme Court Reports; the portal describes the reported judgments and search facilities. Public search access does not by itself establish permission for bulk copying or commercial re-hosting. ([Supreme Court circular](https://cdnbbsr.s3waas.gov.in/s3ec0490f1f4972d133619a60c30f3559e/uploads/2025/05/2025050982.pdf), [SCR portal](https://scr.sci.gov.in/scrsearch/))
- Government eCourts materials describe services for case status, cause lists, orders/judgments and e-filing; eCourts material also describes APIs shared with specific government integrations. Obtain the correct access and usage agreement for Lirava instead of assuming an open public API. ([eCourts project overview](https://sdupune.nic.in/ecourts/), [eCourts system overview](https://s3bf424cb7b0dea050a42b9739eb261a3a.s3waas.gov.in/ecourts/))
- A separate provider called eCourtsIndia publishes commercial API documentation and says its service is not a government/court service. Treat it as a vendor, not an official eCourts API; assess its terms, source lineage, and accuracy before use. ([eCourtsIndia API docs](https://staging.ecourtsindia.com/api/docs), [provider's India Code source/method note](https://indiacode.ecourtsindia.com/about/))
- A 2026 Harvey announcement describes a commercial partnership with SCC Online and an integration for mutual customers. This is evidence that a negotiated integration model is possible, not a guarantee that the same API or terms will be offered to Lirava. ([Harvey–SCC Online partnership announcement](https://www.harvey.ai/blog/harvey-partners-with-scc-online))

## 2. Data-source map

| Source | Useful content | Recommended route for Lirava | Gate before ingestion |
|---|---|---|---|
| **SCC Online** | Reported judgments, SCC citations, headnotes/editorial material, legislation and other licensed collections | Request a commercial product/API or AI/RAG partnership. Prefer a scoped integration for mutual subscribers if that is what the vendor authorizes. Support federated search (query at SCC, display permitted result metadata, open the full result at SCC) as an initial option. | Written terms must expressly cover API/search, commercial SaaS use, storage/cache duration, indexing and embeddings, excerpts and answer display, customer entitlements, model processing, logs/backups, takedown/deletion, and permitted derivative metadata. The standard individual-user terms are not enough for re-hosting. |
| **Manupatra** | Case law, legislation, commentary and other licensed databases | Contact the publisher for a commercial integration/data licence. If unavailable, offer a user-initiated link/open-at-source workflow only where the user's subscription terms permit it. | Written permission must override or specifically license the restrictions in its published terms, including automated access, combining data, and searchable storage. Do not infer permission from the user's login. |
| **Indian Kanoon** | Searchable judgments and legal materials; exact API/reuse offer must be confirmed directly | Ask for a current API, SaaS, and redistribution/AI licence with coverage and rate-limit documentation. In the interim, provide source links and user-initiated research. | No broad commercial ingestion permission was verified in this review. Get direct written terms for extraction, caching, embeddings, snippets, multi-tenant access, output, attribution, and deletion before connecting it as a data source. |
| **Supreme Court Reports (SCR)** | Official SCR-reported Supreme Court judgments and associated portal search | Build a source link and metadata connector first. Ask the Supreme Court/NIC for bulk/API access and reuse rules before creating a local full-text corpus. Download or import only by a method the source authorizes. | Confirm scope (reportable judgments versus all orders), source format, access limits, reuse rights, refresh method, attribution, and whether page images/PDFs may be stored and indexed. |
| **Judgments and Orders portal / High Court portals** | High Court and Supreme Court judgments, orders, neutral citations, court-hosted documents | Request an authorized data/API integration from eCommittee/NIC and from courts where needed. Build court-specific connectors only where permitted. Make an official-source link available even where local indexing is not licensed. | Access varies by portal. Some public search journeys use CAPTCHA or other controls. Do not bypass those controls or scrape at scale; obtain a documented feed or permission. Confirm court-specific coverage, anonymization, source freshness, and permitted caching. |
| **eCourts case status, orders and cause lists** | CNR/case history, listing/hearing information, orders, cause lists and filing status | Seek an official partner/integration route. Meanwhile allow lawyers to enter a CNR and record a manually verified court update with a source URL and timestamp. Evaluate third-party APIs separately as paid vendors. | Confirm authorization, permitted commercial use, rate limits, freshness, data fields, correction process, and whether automated alerts are allowed. Distinguish government systems from private services using court data. |
| **India Code and Official Gazette** | Central Acts, rules, notifications and legislative amendments | Use official source pages and Gazette documents as the provenance of record. Begin with a human-reviewed importer for selected Acts, then add a documented official interface if available. Track amendments and commencement dates as versions instead of overwriting text. | Check applicable reuse terms and any interface-specific terms. Store official URL, Gazette reference/date, retrieval time and checksum. Treat OCR/transcription as unverified until checked against the source image/text. |
| **State Gazettes, State Acts and subordinate legislation** | State-specific statutes, rules, regulations, circulars and notifications | Add state-by-state only after identifying official portals, source formats, update cadence, and validation owners. Start with states demanded by pilot firms. | Coverage is fragmented. Track each state's completeness and last verification; never imply national completeness from a few state feeds. |
| **LiveLaw, Bar & Bench, journals and commentary publishers** | News, analysis, headnotes, commentary and editorial summaries | License specific content if it adds clear value; otherwise keep these as optional external links. | Do not treat public visibility as a content licence. Editorial summaries and publisher headnotes are separate content from the underlying judicial order and require their own rights review. |
| **Law firm/customer documents** | Pleadings, orders, research notes and internal precedent banks | Keep customer-uploaded files inside that customer's own workspace and access policy. Offer firm-specific private collections only after multi-tenant permissions and admin controls exist. | Confirm customer authority, confidentiality, retention, deletion, privilege, and whether the source document may be used for model training. Default to no cross-customer use and no training. |

## 3. Partnership and access plan for SCC Online and other paid services

### Stage A — Ask for a product licence, not just a subscriber account

Send SCC Online and Manupatra a short product brief: Lirava is a commercial legal-research SaaS for Indian advocates; it needs searchable case law and legislation inside a matter workspace, with source attribution and links. Ask for a meeting with their licensing/product/API team and request a written proposal covering:

- API, search API, bulk feed, or partner connector availability and supported content sets.
- Whether access is per firm, per user, per query, or usage tier; how SSO and entitlements are verified.
- Whether Lirava may persist source files, text, metadata, paragraph chunks, citations, embeddings, and cached results; permitted retention and deletion rules.
- Whether prompts/answers may be sent to a model provider and whether vendor content may be used in generated summaries or draft outputs.
- What snippets and source text Lirava may display, print, export, or attach to a lawyer's draft.
- Whether content may be combined with public court judgments, customer documents, and other publishers' datasets.
- Required attribution, hyperlinks, logos/marks, disclaimers, coverage metadata, and audit reporting.
- Customer-specific access controls, geographic/data-processing requirements, breach obligations, service limits, uptime, support, price, and contract termination behavior.
- Rights to continue serving already-created lawyer work product after a source contract ends, while deleting/licensing out any underlying restricted source content as required.

**Do not** make a single Lirava research login and let all customers use it. Do not store a user's password or automate their browser session. Do not assume that a firm's subscription includes commercial API, SaaS, AI, embedding, or redistribution rights.

### Stage B — Offer two integration shapes

1. **Federated/source-hosted research (best first commercial integration):** Lirava sends a query using a vendor-approved customer entitlement; vendor results open at the vendor or are displayed as permitted metadata/snippets. The vendor retains the licensed full text. Lirava records source ID, citation, link, and a research note only within the contract's allowance.
2. **Licensed in-product corpus:** The vendor provides a feed/API and expressly grants Lirava permission to store/index content for entitled customer workspaces. Lirava applies source-specific access filters to retrieval and display. This is more seamless but requires broader rights and stronger audit/deletion controls.

The contract should say which shape is allowed. Do not build the second shape from a licence intended for the first.

### Stage C — Indian Kanoon and other research providers

Ask each provider the same questions. If no written commercial terms are available, keep the integration to links or user-directed import of a document the lawyer is entitled to upload; do not convert that into central corpus ingestion. For any customer-provided export, require a clear statement that the customer has the right to upload it and keep it only in that customer's segregated workspace, with deletion controls and no cross-customer retrieval.

## 4. Public and official source strategy

### Legislation

1. Select an initial practice area and 2–3 pilot jurisdictions. Do not start by promising every Central and State law.
2. For each Act, collect the official source document/page, Act number/year, Gazette references, amendment events, commencement/effective dates, repealed/saved status, schedules, rules, and source retrieval time.
3. Version each amendment. A query must be able to ask for the text effective on a given date, especially for events before/after commencement of a new code.
4. Have a legal-content reviewer compare extracted sections against the Gazette/official source. Store OCR text separately from verified text and label its confidence.
5. Show source and last-checked date in both answers and the legal coverage screen. A base-section citation match must not be labelled as verification of every subsection or of current applicability.

### Judgments

1. Use the SCR platform as the first Supreme Court discovery target and the judgments.ecourts.gov.in / official court portals for relevant decisions. Request bulk access or a feed rather than assuming search pages are a dataset licence.
2. Start with official judgment/order text, metadata, and neutral citations. Keep headnotes, reporter pages, editorial summaries, and publisher-generated classification fields as separately licensed content.
3. Store original PDF/HTML reference and a checksum. Extract paragraph boundaries, page references, case number, court, decision date, judges/bench, parties, neutral citation, cited authorities, and cited statutes when present.
4. Maintain relationships between versions and parallel citations. Do not merge records just because titles look alike; preserve separate orders and judgments in the same proceeding.
5. Add treatment/citation history only from a licensed, sourced dataset or a clearly labelled and human-reviewed process. Never infer “good law” merely because a citation exists.

### Court status and cause lists

1. Request official access details for CNR-based status, order downloads, hearing history, and cause lists from the eCommittee/NIC or the appropriate court authority.
2. Use a third-party court-data API only after reviewing the vendor contract and tracing sample records back to official court sources. Mark it as a third-party feed in the UI.
3. Until an authorized feed exists, make manual updates easy: user enters CNR/court/date, opens the official source, confirms the event, and saves the check time and source URL.
4. When a portal cannot be reached or data is stale, preserve the last value with its timestamp and display “not refreshed”; never imply a live status.

## 5. Lirava target architecture

### Current baseline from the checked-out code

- `lirava-api/src/services/admin/ingestion-pipeline.ts` ingests administrator-uploaded Act files, extracts numbered sections, and makes the provisions searchable.
- `lirava-api/src/services/legal/judgments.ts` has a separate full-text judgment indexing/search path, but the API README says the standard `services/legal/rag.ts` answer retrieval does not call that full-text search.
- The current corpus and citation verifier have explicit coverage gaps. Lirava's product review also found that SCC Online and other reporter citation forms are not fully verified.
- PostgreSQL is the source of truth for uploaded documents and records, with Qdrant used for derived vector search. The current admin ingestion path needs a source-rights layer before it is used for commercial third-party datasets.

### Proposed logical components

```text
Official portals / licensed vendor APIs / approved customer imports
                         │
             Source-specific connectors
                         │
       Rights + entitlement + provenance checks
                         │
       Ingestion queue, checksum, and versioning
                         │
     Normalize → OCR/parse → review → publish
                         │
 PostgreSQL canonical source records + restricted raw files
                         │
             Approved chunks and embeddings
                         │
 Retrieval planner filters by source, licence, tenant,
          court, jurisdiction, date, and entitlement
                         │
 Answer with pinpoint citations, version, confidence,
            source link, and coverage warnings
```

### Suggested data model

Implement these as a separate legal-content schema or service before expanding the corpus:

- `legal_sources`: publisher/court, source type, canonical URL, connector, access mode, owner/contact, terms URL and review date.
- `legal_licenses`: contract ID, datasets, permitted purposes, tenant/user scope, storage/cache periods, embedding/model rights, excerpt/output rights, start/expiry, deletion requirements, and renewal owner.
- `legal_documents`: document type, court/jurisdiction, neutral and parallel citations, Act/rule identifiers, date, bench, case numbers, source ID, licence ID, source URL, checksum, language, status, and last verified time.
- `legal_document_versions`: source version, effective dates, retrieved time, supersedes/superseded-by links, correction reason, and reviewer.
- `legal_segments`: page and paragraph coordinates, section/subsection, text/OCR state, confidence, and allowed retrieval/display scopes.
- `legal_citations` and `legal_treatments`: citation edges, cited paragraph, citing paragraph, treatment label, source, confidence, and review status.
- `source_sync_runs`: connector version, request window, records found/added/changed/removed, errors, rate-limit events, and approval status.
- `tenant_source_entitlements`: firm/user plan and dataset access. Retrieval must enforce this server-side, never from a UI-only toggle.

For licensed content, one `licence_id` must follow a record through raw storage, normalized text, chunks, vector points, cached results, logs, exports, and backups. A licence expiry or deletion request needs a traceable purge job for all derived copies.

### Ingestion pipeline changes

1. **Register source and rights:** no connector can publish records without an active source profile and a reviewed permission manifest.
2. **Fetch within allowed limits:** use vendor-supported API/feed, official download, or authorized customer import. Record request and response metadata; respect rate limits and retry-after signals.
3. **Preserve source artefacts:** store only what the licence permits. Hash every fetched file; keep source URL and retrieval timestamp; don't rewrite original text.
4. **Parse by type:** Act/rule, judgment, order, circular, cause-list entry, and customer file need separate parsers and validation rules.
5. **Validate and review:** detect OCR, missing pages, duplicate citations, date/metadata conflicts, unknown sections, and citation parsing errors. Hold low-confidence or changed records for human review.
6. **Version, don't overwrite:** amendments and corrected judgments create versions with dates and supersession links. Support “law as on” dates.
7. **Publish by entitlement:** create chunks and vectors only for datasets and scopes permitted by the licence. Isolate source datasets if contract terms require it.
8. **Monitor and withdraw:** compare expected versus actual feed counts, stale-source windows, failed links, licence expiry, and provider corrections. Revoke content from search promptly when needed.

### Retrieval and user experience

- Add a `Research Sources` selector and a per-firm entitlement view. Only show data licensed to the signed-in organization.
- Show the source category on each hit: official court text, official legislation, licensed reporter, licensed commentary, customer file, or OCR/unverified extraction.
- In answers, citations open the exact paragraph/page and link out to the original or licensed source. Display date, court, neutral citation, reporter citations where licensed, and the source/version used.
- Show coverage badges such as “Supreme Court SCR through [date]”, “High Court feeds: selected courts only”, and “SCC Online available for this firm through connected subscription”. Calculate these from sync state, not hand-written marketing copy.
- When a vendor source is unavailable or the tenant has no entitlement, say so; fall back to available sources and label the reduced coverage.
- Let the lawyer narrow by court, date range, judge/bench, Act/section, neutral citation, case type, and party, but do not promise filters when the feed lacks those fields.
- Keep a source panel with “open original”, “copy citation”, “save to matter research note”, and “report source/citation issue”.

## 6. Phased delivery plan

### Phase 0 — Rights and scope (1–3 weeks; product/legal/business)

- Choose the first customer segment and pilot area (for example, criminal litigation in a small set of courts, reflecting the current product focus).
- Create a dataset inventory and a coverage promise that is narrow enough to maintain.
- Send licensing/API enquiries to SCC Online, Manupatra, Indian Kanoon, and any other candidate provider.
- Ask the Supreme Court/NIC/eCommittee for SCR and eCourts technical access, reuse rules, and partner process.
- Obtain a written data-handling review covering licensed content, customer documents, source terms, confidentiality, retention, and model providers.
- **Exit gate:** no paid-platform ingestion work begins until a written license path and source-use policy are approved.

### Phase 1 — Rights-aware corpus foundation (3–5 weeks; backend/platform)

- Add source registry, licence manifests, provenance fields, versioning, entitlement checks, and ingestion audit logs.
- Separate judgment/order types from statute ingestion; add a staging/review status before publish.
- Add derived-data deletion hooks for PostgreSQL, Qdrant, caches, and backups according to each agreement.
- Add tests that prove a user in one firm cannot retrieve another firm's licensed content and expired data is excluded.
- **Exit gate:** a test dataset can be imported, versioned, reviewed, queried, and purged with an end-to-end rights trace.

### Phase 2 — Official-source pilot (4–8 weeks; legal data + backend)

- Choose a bounded set of Central Acts, relevant amendments/rules, and Supreme Court SCR judgments for one practice area.
- Import through a source-confirmed method; compare extracted text with source pages/PDFs; record reviewer and coverage date.
- Integrate the existing judgment search path into standard RAG only after paragraph-level citations and retrieval evaluations pass.
- Build the source coverage page and an internal stale/missing-source dashboard.
- **Exit gate:** advocate-reviewed benchmark queries have traceable sources and the product states corpus boundaries accurately.

### Phase 3 — Licensed vendor integration (parallel with Phase 2; partnerships + platform)

- If a vendor offers an approved API: ship federated search first, then licensed in-product indexing if the contract permits and there is clear user demand.
- Implement vendor OAuth/SSO or entitlement confirmation; do not use shared vendor credentials.
- Display vendor content only within license scope; enforce attribution, excerpt, cache, and deletion rules.
- Track per-customer use for vendor reporting/billing without placing confidential matter text in vendor logs beyond the approved flow.
- **Exit gate:** vendor, Lirava, and pilot firm confirm the entitlement and user experience in a written pilot addendum.

### Phase 4 — Court status and docket integrations (6–12 weeks; product + partnerships)

- Implement CNR/case metadata and manual verified status first.
- Add authorized official or contract-backed case-status/cause-list feeds court by court.
- Introduce hearing/deadline items with source, timestamp, owner, reminders, and explicit lawyer confirmation.
- Do not calculate a statutory/procedural deadline from incomplete case facts without displaying the rule and assumptions.
- **Exit gate:** reconciliation shows Lirava's displayed status matches the authoritative source in the pilot court, with stale-data behavior verified.

### Phase 5 — Scale coverage and productize (ongoing)

- Add further States, High Courts, tribunals, languages, and publishers based on usage and signed data rights.
- Add proposition-level precedent treatment and reporter citation linking only when sourced and licensed.
- Publish a customer-facing coverage matrix, update dates, supported citation formats, and known gaps.
- Track coverage, freshness, citation accuracy, source uptime, and license cost per active research user.

## 7. Evaluation and release gates

Before enabling new legal data for customers, test:

- **Source integrity:** every result has an accessible source URL or licensed source ID, checksum, date, and rights record.
- **Text fidelity:** extracted paragraphs match the original; OCR is clearly separated and confidence-scored; pages aren't silently dropped.
- **Citation resolution:** neutral citation, case number, party title, reporter citation, and parallel citation link to the same proceeding only when verified.
- **Version/date accuracy:** amendments, commencement, repeals/savings, and “law as on date” retrieval return the correct version for test scenarios.
- **Retrieval quality:** a benchmark set curated by practising advocates measures relevant authority recall, source precision, and unsupported answer rate by court and topic.
- **Entitlement security:** different firms, users, plans, and expired subscriptions cannot see restricted source text, vectors, cached snippets, exports, or each other's workspace files.
- **Source freshness:** stale feeds, source outages, withdrawn documents, and corrected records produce visible status rather than silent confidence.
- **Protected material:** review filters and handling for sealed/restricted records, anonymization directions, sensitive personal details, and customer confidentiality.
- **Cost and performance:** query latency, vendor calls, token costs, indexing/storage costs, and rate limits remain acceptable under pilot concurrency.

## 8. Immediate next actions

1. Name one owner each for data partnerships, legal-content review, backend ingestion, and product coverage claims.
2. Send the licensing questionnaire in Section 3 to SCC Online and Manupatra; request API/AI licensing and a mutual-customer integration path.
3. Contact Indian Kanoon for current API, bulk access, and commercial AI terms; avoid assuming its public search is a reusable data feed.
4. Contact the Supreme Court/NIC/eCommittee for SCR and eCourts data access documentation and permitted reuse. Ask specifically about bulk judgment text and CNR/status APIs.
5. Select one limited corpus pilot and create its source inventory, sample queries, advocate review panel, and release criteria.
6. Build the rights/provenance model before adding a new bulk data source to the current Admin corpus importer.

## 9. Source links reviewed

- [SCC OnLine general-user terms](https://www.scconline.com/TermsForGeneralUser.htm) — licence scope, commercial-use and storage/combination restrictions.
- [Manupatra terms (PDF)](https://www.manupatrafast.in/Regs/Terms.pdf?v=4) — intellectual property, automated monitoring, combination, and searchable storage clauses.
- [Supreme Court circular launching SCR](https://cdnbbsr.s3waas.gov.in/s3ec0490f1f4972d133619a60c30f3559e/uploads/2025/05/2025050982.pdf) — SCR platform launch and access route.
- [Supreme Court Reports portal](https://scr.sci.gov.in/scrsearch/) — official SCR search portal and description.
- [eCourts project overview](https://sdupune.nic.in/ecourts/) — official service descriptions including case status, cause lists, notifications, and integrations.
- [eCourts project system overview](https://s3bf424cb7b0dea050a42b9739eb261a3a.s3waas.gov.in/ecourts/) — e-filing and judgment search service descriptions.
- [eCourtsIndia API docs](https://staging.ecourtsindia.com/api/docs) and [IndiaCode by eCourtsIndia source/method](https://indiacode.ecourtsindia.com/about/) — third-party provider materials; not an official Government of India API or endorsement.
- [Harvey and SCC Online partnership announcement](https://www.harvey.ai/blog/harvey-partners-with-scc-online) — example of a negotiated research-platform integration.
- [India Code official portal](https://www.indiacode.gov.in/) — Government of India legislation repository; verify current access/reuse terms and source links before automated collection.

