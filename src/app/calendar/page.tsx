import type { Metadata } from "next";
import CalendarView from "@/components/calendar/CalendarView";

export const metadata: Metadata = {
  title: "Case Calendar · Lirava",
  description: "View dates recorded on your matters and confirm court dates against the official court source.",
};

export default function CalendarPage() {
  return <CalendarView />;
}
