import type { Metadata } from "next";
import { InformationPage } from "@/components/legal/InformationPage";

export const metadata: Metadata = {
  title: "Legal source coverage | Lirava",
  description: "What Lirava checks in its loaded statute and case-law library, and what an unverified citation means.",
};

export default function LegalCoveragePage() {
  return (
    <InformationPage eyebrow="Sources and verification" title="Know what the library can check.">
      <p>Lirava can only retrieve and verify material available in the legal library configured for the deployment. Coverage changes as sources are loaded. This page describes the current code behavior; it does not claim that every source listed below is present in a particular production database.</p>

      <h2>Statutes</h2>
      <p>The built-in statute collection is a starter set, not a complete or automatically updated source of law. Administrators can add Acts by uploading readable text, PDF, or Word files. An Act is searchable only after its sections are extracted and the document reports a ready status. Scanned files need OCR first.</p>
      <p>A statute citation check looks for the base section in the loaded library. It does not verify every sub-clause in a citation. When an offence date is available, the verifier can warn about the 1 July 2024 transition between the older criminal codes and BNS, BNSS, and BSA; check the applicable text and amendments for the matter itself.</p>

      <h2>Case law</h2>
      <p>Answer retrieval uses case summaries and precedent records in the configured library, plus any matching material in its legal vector index. The built-in seed contains nine landmark precedent summaries. The code also contains a separate full-text Supreme Court judgment index, but the standard answer-retrieval path does not currently search that index. Do not assume comprehensive Supreme Court or High Court coverage.</p>
      <p>The deployment&apos;s actual coverage depends on which records have been loaded and indexed. This page does not publish a complete court-by-court or year-by-year inventory. Ask the deployment administrator to confirm coverage and source freshness for a specific research task.</p>

      <h2>What citation checks mean</h2>
      <ul>
        <li><strong>Verified citation:</strong> a matching record was found in the currently loaded library. This is not a guarantee that the legal proposition is correct or that the authority remains good law.</li>
        <li><strong>Quote check:</strong> quoted words can be compared only when the matching judgment text is available. If the library holds only a citation record or summary, the quote cannot be verified.</li>
        <li><strong>Unverified:</strong> the library could not confirm the citation. This means “not checked by this library,” not “false” or “non-existent.”</li>
      </ul>

      <h2>Known coverage gaps</h2>
      <p>When no matching record is found, the verifier explicitly treats SCC, SCC OnLine, AIR, SCALE, High Court neutral citation forms, and CPC Orders and Rules as coverage gaps. A citation may still be checked if an exact corresponding record has been loaded; absence from the library should not be read as a negative finding. Other gaps may exist because the library is deployment-specific.</p>

      <h2>Use and review</h2>
      <p>Open the source shown with an answer and confirm the text, date, jurisdiction, and treatment of the authority before relying on it. Lirava assists legal professionals; it does not replace independent legal research or professional judgment.</p>
    </InformationPage>
  );
}
