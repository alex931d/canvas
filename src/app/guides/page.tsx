import { redirect } from "next/navigation";

/** The guides are listed with the tools. */
export default function GuidesPage() {
  redirect("/tools#guides-title");
}
