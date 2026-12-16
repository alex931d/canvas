import "server-only";

import { LmsError, lmsFetch } from "./address";
import type { HandinFile, LmsAssignment, LmsClient, LmsCourse } from "./types";

/*
 * Moodle, through its web services with the student's own token for the
 * Moodle app's service (Preferences, Security keys, "Moodle mobile web
 * service"). Handing in: upload the file to a draft area, save it as the
 * submission, then submit it for grading.
 * https://docs.moodle.org/dev/Web_service_API_functions
 */

type Site = { userid: number; fullname: string; sitename: string };

export class MoodleClient implements LmsClient {
  private site: Site | null = null;

  constructor(
    private readonly base: string,
    private readonly token: string,
  ) {}

  private async call<T>(
    fn: string,
    params: Record<string, string | number> = {},
  ): Promise<T> {
    const body = new URLSearchParams({
      wstoken: this.token,
      wsfunction: fn,
      moodlewsrestformat: "json",
    });
    for (const [k, v] of Object.entries(params)) body.set(k, String(v));
    const res = await lmsFetch(`${this.base}/webservice/rest/server.php`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!res.ok)
      throw new LmsError(`Moodle answered with an error (${res.status}).`);
    const json = (await res.json()) as T & {
      exception?: string;
      errorcode?: string;
      message?: string;
    };
    if (
      json &&
      typeof json === "object" &&
      "exception" in json &&
      json.exception
    ) {
      if (json.errorcode === "invalidtoken")
        throw new LmsError(
          "Moodle didn't accept the security key. Copy it again and reconnect.",
          401,
        );
      if (json.errorcode === "accessexception")
        throw new LmsError(
          "Moodle's web services aren't open to this key. Ask the school to allow the Moodle app.",
          403,
        );
      throw new LmsError(
        json.message ? `Moodle: ${json.message}` : "Moodle refused that.",
      );
    }
    return json;
  }

  private async me() {
    return (this.site ??= await this.call<Site>(
      "core_webservice_get_site_info",
    ));
  }

  async whoAmI() {
    const s = await this.me();
    return s.fullname || s.sitename || "Moodle";
  }

  async courses(): Promise<LmsCourse[]> {
    const { userid } = await this.me();
    const rows = await this.call<
      { id: number; fullname: string; visible?: number }[]
    >("core_enrol_get_users_courses", { userid });
    return rows
      .filter((c) => c.visible !== 0)
      .map((c) => ({ id: String(c.id), name: c.fullname }));
  }

  async assignments(courseId: string): Promise<LmsAssignment[]> {
    const res = await this.call<{
      courses: {
        assignments: {
          id: number;
          cmid: number;
          name: string;
          duedate: number;
          configs: {
            plugin: string;
            subtype: string;
            name: string;
            value: string;
          }[];
        }[];
      }[];
    }>("mod_assign_get_assignments", { "courseids[0]": courseId });
    const list = res.courses[0]?.assignments ?? [];
    const out: LmsAssignment[] = [];
    for (const a of list) {
      const takesFiles = a.configs.some(
        (c) =>
          c.plugin === "file" &&
          c.subtype === "assignsubmission" &&
          c.name === "enabled" &&
          c.value === "1",
      );
      let submitted = false;
      try {
        const st = await this.call<{
          lastattempt?: { submission?: { status?: string } };
        }>("mod_assign_get_submission_status", { assignid: a.id });
        submitted = st.lastattempt?.submission?.status === "submitted";
      } catch {
        // Not able to see its status: list it anyway.
      }
      out.push({
        id: String(a.id),
        name: a.name,
        dueAt: a.duedate ? new Date(a.duedate * 1000).toISOString() : null,
        url: `${this.base}/mod/assign/view.php?id=${a.cmid}`,
        takesFiles,
        submitted,
      });
    }
    return out;
  }

  async submit(
    courseId: string,
    assignmentId: string,
    file: HandinFile,
    comment: string,
  ) {
    // 1. Into a draft area of this person's files.
    const form = new FormData();
    form.append("token", this.token);
    form.append("filearea", "draft");
    form.append("itemid", "0");
    form.append(
      "file_1",
      new Blob([file.bytes as Uint8Array<ArrayBuffer>], { type: file.type }),
      file.name,
    );
    const up = await lmsFetch(`${this.base}/webservice/upload.php`, {
      method: "POST",
      body: form,
    });
    if (!up.ok)
      throw new LmsError(`Moodle didn't take the file (${up.status}).`);
    const uploaded = (await up.json()) as
      { itemid?: number; error?: string }[] | { error?: string };
    const itemid = Array.isArray(uploaded) ? uploaded[0]?.itemid : undefined;
    if (!itemid)
      throw new LmsError(
        `Moodle didn't take the file${!Array.isArray(uploaded) && uploaded.error ? `: ${uploaded.error}` : "."}`,
      );
    // 2. Save it as the submission, 3. hand it in.
    // (A comment isn't sent: Moodle only takes text where the assignment asks for online text.)
    void comment;
    const params: Record<string, string | number> = {
      assignmentid: assignmentId,
      "plugindata[files_filemanager]": itemid,
    };
    const saved = await this.call<{ item?: string; message?: string }[]>(
      "mod_assign_save_submission",
      params,
    );
    if (Array.isArray(saved) && saved.length)
      throw new LmsError(
        `Moodle: ${saved[0].message ?? "it couldn't save the submission."}`,
      );
    await this.call("mod_assign_submit_for_grading", {
      assignmentid: assignmentId,
      acceptsubmissionstatement: 1,
    });
    const a = (await this.assignments(courseId).catch(() => [])).find(
      (x) => x.id === assignmentId,
    );
    return a?.url ?? `${this.base}/course/view.php?id=${courseId}`;
  }
}
