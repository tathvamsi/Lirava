# Lirava — Pitch Deck

> **AI Legal Workspace for Indian Litigation Teams**  
> Matter-centred case memory, quote-verified fact extraction, pinpoint citations, and court-ready drafting.

---

## Slide 1 — Title
**Lirava**  
*Walk into court ready.*  
An AI workspace for Indian litigating advocates and chambers — built to turn raw case bundles into verified facts, checked citations, and court-ready drafts.

*Speaker note:* Lirava is not another generic chat box. It is a matter-centred workspace designed around how Indian advocates actually prepare a brief, verify law, and draft pleadings.

---

## Slide 2 — The Problem: 11:42 PM in Chambers
- **Buried in Paper:** Before a morning bail or injunction hearing, advocates sift through hundreds of pages of FIRs, chargesheets, witness statements, notices, and mixed-language records.
- **Scattered Context:** Every new AI chat starts from zero. Facts, dates, and strategies get lost across tabs and documents.
- **The Generic AI Trap:** Standard AI chatbots invent case names, confuse old **IPC / CrPC / IEA** sections with the new **BNS / BNSS / BSA (2023)** codes, and never tell you what the record actually leaves out.

*Speaker note:* In litigation, speed without traceability is dangerous. One fabricated citation or missed contradiction in court costs credibility.

---

## Slide 3 — Why Generic AI Fails in Court
| Generic Chatbots | What Indian Litigation Requires |
| :--- | :--- |
| Answers from ungrounded memory | Answers tied to **file, page, and verbatim excerpt** |
| Invents SCC / AIR / SC citations | **Deterministic verification** against statute & Supreme Court records |
| Confident guesses when unsure | Plain **"Gaps"** callout whenever the record is silent |
| One-off chats with no case memory | Persistent **matter workspace** & lawyer-confirmed **Case Tree** |

---

## Slide 4 — Introducing Lirava
**One workspace from bundle upload to court filing.**

1. **Hand Over the Matter:** Guided 5-step intake captures parties, court, key dates, urgency, and all case files in one place.
2. **Read & Index Every Page:** Extracts PDFs, Word files, spreadsheets, and scanned documents (with OCR/vision support) into a page-level searchable record.
3. **Ask & Verify:** Open multiple chats inside the same matter—all sharing one confirmed memory tree and citing exact pages.
4. **Draft & Export:** Generate court-margin pleadings, notices, and strategy plans; edit live and export to Word (`.docx`) or PDF.

---

## Slide 5 — Trust Architecture: Quote-Verified Case File & Case Tree
- **Verbatim-Quote Gate:** When Lirava extracts parties, chronology, facts, and claims from case papers, every single item must match an exact quote in the uploaded document—and its page number is resolved deterministically. Unverified items are dropped.
- **Human-in-the-Loop Case Tree:** Organizes every matter into *Parties, Facts, Chronology, Issues, Law & Authorities, Arguments, Evidence,* and *Open Questions* with *supports / contradicts / cites* links.
- **You Stay in Control:** Extracted facts remain **proposed** until the advocate marks them **confirmed** or **disputed**.

---

## Slide 6 — Pinpoint Citations & Automated Citation Check
- **Structured Answers:** Every answer leads with the **Bottom line** (with a certainty indicator), followed by analysis, explicit **Gaps**, and a concrete **Next move**.
- **Clickable Source Popups:** `[D1]`, `[S1]`, and `[T1]` chips open the exact page excerpt from your file, the statutory text, or the confirmed Case Tree entry.
- **Deterministic Post-Check:** Every statute section and case citation in an answer is checked against the PostgreSQL legal library—flagging verified authorities, mismatches, coverage limits, and pre/post–1 July 2024 criminal code transitions.

---

## Slide 7 — Four Specialist Legal Workflows
Behind one prompt bar, Lirava routes tasks to four focused legal modes:
1. **Nyaya (Research):** Statutory interpretation, ratio decidendi, and BNS/BNSS/BSA ↔ IPC/CrPC/IEA concordance.
2. **Vakil (Drafting):** Bail applications, quashing petitions, plaints, affidavits, and Section 138 NI Act demand notices with guided missing-fact checklists.
3. **Pramaan (Evidence Audit):** Chronological fact matrices, FIR vs. deposition contradictions, Section 63 BSA / 65B electronic evidence audits, and cross-examination prep.
4. **Docket (Chamber & Deadlines):** Statutory limitation tracking, hearing-prep briefs, and filing checklists.

---

## Slide 8 — Multilingual India-First Design & Court Drafting
- **Ask in Your Language:** Supports queries in major Indian scripts (Hindi, Marathi, Kannada, Tamil, Telugu, Malayalam, Bengali, Gujarati, and more), translating queries into precise English legal terms for search while answering in the language requested.
- **Draft in English or Regional Languages:** Configure your preferred document language per user or per request, keeping section and case citations in standard checkable form.
- **Court-Ready Export:** Split-screen **Artifact Board** with Court Paper view, rich-text editing, interactive action plans, and one-click `.docx` (full Unicode/Indic support) and `.pdf` export.

---

## Slide 9 — Built for Solo Advocates & Litigation Chambers
- **Personal Knowledge Collections:** Upload your chamber's own precedents, orders, and templates and attach them to any chat or matter.
- **Private Notes, Memory & Scheduled Automations:** Keep private matter notes, standing drafting preferences, and recurring morning hearing-prep runs.
- **Flexible AI & Connectors:** Choose between Lirava's self-hosted model server or hosted models (NVIDIA / Sarvam), and connect tools like Gmail, Google Drive, Calendar, Outlook, and Notion via OAuth.
- **Strict Per-User Isolation:** Every matter, file, chat, and knowledge base is scoped to the authenticated account.

---

## Slide 10 — Current Corpus & Platform Readiness
- **Statute Library Extracted:** 16 core Indian Acts parsed into structured section records (BNS, BNSS, BSA, IPC, CrPC, IEA, Constitution, CPC, Contract Act, NI Act, Limitation Act + Schedule, NDPS, PMLA, POCSO, PCA, IT Act, SC/ST Act).
- **Supreme Court Coverage:** 38,397 deduplicated Supreme Court judgment records (1950–2026) with mined parallel citations (`SCC`, `SCC OnLine`, `AIR`, `SCALE`).
- **End-to-End Evaluation Suite:** Benchmarked against 5 multi-document litigation scenarios (Murder Bail, Anticipatory Bail + Kannada draft, Sec. 138 Cheque Dishonour, SC/ST Act, Illegal Detention + Hindi brief).

---

## Slide 11 — Roadmap & Call to Action
**Near-Term Focus**
- Deepen validation on real, consented, scanned litigation bundles (starting with high-frequency criminal & Sec. 138 NI Act workflows).
- Expand parallel judgment-paragraph indexing and OCR accuracy on regional-language scans.
- Onboard early pilot advocates and chambers into daily case preparation.

**Try Lirava on Your Next Case**  
Upload one matter bundle. Ask one hard question. Verify every line down to the page.
