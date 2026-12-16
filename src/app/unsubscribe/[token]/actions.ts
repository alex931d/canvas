"use server";

import { refresh } from "next/cache";
import { setByToken } from "@/lib/digest/weekly";

/** The unsubscribe page's buttons. The unguessable token is the only key: no sign-in needed. */
export async function setWeeklyFromLink(token: string, on: boolean) {
  await setByToken(token, on);
  refresh();
}
