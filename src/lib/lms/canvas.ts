import "server-only";

import { LmsError, lmsFetch } from "./address";
import type { HandinFile, LmsAssignment, LmsClient, LmsCourse } from "./types";

/*
 * Canvas LMS, through its REST API with the student's own access token
 * (Account, Settings, New access token). Handing in a file is three steps:
 * ask where to upload it, upload it there, then submit it to the assignment.
 * https://canvas.instructure.com/doc/api/submissions.html
 */

export class CanvasClient implements LmsClient {
  constructor(
    private readonly base: string,
    private readonly token: string,
  ) {}

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await lmsFetch(`${this.base}/api/v1${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: "application/json",
        ...(init.headers ?? {}),
      },
    });
    if (res.status === 401)
      throw new LmsError(
        "Canvas didn't accept the access token. Make a new one and connect again.",
        401,
      );
    if (res.status === 403)
      throw new LmsError(
        "Canvas says you can't do that here (the assignment may be closed).",
        403,
      );
    if (!res.ok)
      throw new LmsError(`Canvas answered with an error (${res.status}).`);
    return (await res.json()) as T;
  }

  async whoAmI() {
    const me = await this.call<{ name?: string; short_name?: string }>(
      "/users/self",
    );
    return me.short_name || me.name || "Canvas";
  }

  async courses(): Promise<LmsCourse[]> {
    const rows = await this.call<
      { id: number; name?: string; access_restricted_by_date?: boolean }[]
    >("/courses?enrollment_state=active&enrollment_type=student&per_page=100");
    return rows
      .filter((c) => c.name && !c.access_restricted_by_date)
      .map((c) => ({ id: String(c.id), name: c.name! }));
  }

  async assignments(courseId: string): Promise<LmsAssignment[]> {
    const rows = await this.call<
      {
        id: number;
        name: string;
        due_at: string | null;
        html_url: string;
        submission_types: string[];
        locked_for_user?: boolean;
        submission?: { workflow_state?: string; submitted_at?: string | null };
      }[]
    >(
      `/courses/${encodeURIComponent(courseId)}/assignments?include[]=submission&order_by=due_at&per_page=100`,
    );
    return rows
      .filter((a) => !a.locked_for_user)
      .map((a) => ({
        id: String(a.id),
        name: a.name,
        dueAt: a.due_at,
        url: a.html_url,
        takesFiles: a.submission_types.includes("online_upload"),
        submitted: !!a.submission?.submitted_at,
      }));
  }

  async submit(
    courseId: string,
    assignmentId: string,
    file: HandinFile,
    comment: string,
  ) {
    const where = `/courses/${encodeURIComponent(courseId)}/assignments/${encodeURIComponent(assignmentId)}`;
    // 1. Where to upload it.
    const slot = await this.call<{
      upload_url: string;
      upload_params: Record<string, string>;
    }>(`${where}/submissions/self/files`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: file.name,
        size: file.bytes.byteLength,
        content_type: file.type,
      }),
    });
    // 2. Upload it (the parameters first, the file last, as Canvas asks).
    const form = new FormData();
    for (const [k, v] of Object.entries(slot.upload_params)) form.append(k, v);
    form.append(
      "file",
      new Blob([file.bytes as Uint8Array<ArrayBuffer>], { type: file.type }),
      file.name,
    );
    const up = await lmsFetch(slot.upload_url, { method: "POST", body: form });
    if (!up.ok)
      throw new LmsError(`Canvas didn't take the file (${up.status}).`);
    const uploaded = (await up.json()) as { id?: number };
    if (!uploaded.id)
      throw new LmsError("Canvas took the file but didn't say where it went.");
    // 3. Submit it.
    const body = new URLSearchParams({
      "submission[submission_type]": "online_upload",
      "submission[file_ids][]": String(uploaded.id),
    });
    if (comment) body.set("comment[text_comment]", comment);
    await this.call(`${where}/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    return `${this.base}${where}`;
  }
}
