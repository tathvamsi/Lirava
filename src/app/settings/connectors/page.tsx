import { Suspense } from "react";
import OpenSettingsRedirect from "@/components/settings/OpenSettingsRedirect";

export const metadata = { title: "Connectors · Lirava" };

export default function ConnectorsPage() {
  // The provider sends people back here after connecting; show the result on the integrations settings page.
  return (
    <Suspense>
      <OpenSettingsRedirect tab="connections" />
    </Suspense>
  );
}
