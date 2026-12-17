import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import Home from "@/components/Home";

export const metadata: Metadata = {
  title: "Lirava — Counsel, meet your tireless paralegal",
  description: "Lirava researches Indian law, reads your case files, and answers with pinpoint citations.",
};

export default async function Page() {
  const user = await getSessionUser();
  if (user) {
    return <Home initialUser={user} />;
  }
  redirect("https://lirava.in");
}
