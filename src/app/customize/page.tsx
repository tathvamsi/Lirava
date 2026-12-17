import { redirect } from "next/navigation";

export const metadata = { title: "Customize · Lirava" };

export default function CustomizePage() {
  redirect("/settings?tab=customization");
}
