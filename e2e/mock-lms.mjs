// Stand-ins for Canvas and Moodle, for the hand-in tests: the parts of their
// APIs the app uses (who am I, courses, assignments, upload, submit), and
// what was handed in, at GET /_state. Canvas is at the root, Moodle under
// /moodle. The app must run with LMS_ALLOW_PRIVATE=1 to reach localhost.
//   node e2e/mock-lms.mjs       (or import { startMockLms } from a test)
import { createServer } from "node:http";

export const CANVAS_TOKEN = "good-canvas-token-1234";
export const MOODLE_TOKEN = "good-moodle-token-5678";

export function startMockLms(port = Number(process.env.MOCK_LMS_PORT ?? 4037)) {
  const base = `http://localhost:${port}`;
  const state = { canvas: [], moodle: [], uploads: [] };
  const read = (req) =>
    new Promise((resolve) => {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => resolve(Buffer.concat(chunks)));
    });
  const send = (res, status, body) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  /** A multipart upload: is there a PDF in it, and what's it called? */
  const upload = (buf) => ({
    pdf: buf.includes(Buffer.from("%PDF-")),
    name: /filename="([^"]+)"/.exec(buf.toString("latin1"))?.[1] ?? null,
    bytes: buf.length,
  });

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, base);
    const body = await read(req);
    const p = url.pathname;
    if (p === "/_state") return send(res, 200, state);

    // ---------------------------------------------------------------- Canvas
    if (p.startsWith("/api/v1/")) {
      if (req.headers.authorization !== `Bearer ${CANVAS_TOKEN}`)
        return send(res, 401, {
          errors: [{ message: "Invalid access token." }],
        });
      if (p === "/api/v1/users/self")
        return send(res, 200, {
          id: 1,
          name: "Ada Lovelace",
          short_name: "Ada",
        });
      if (p === "/api/v1/courses")
        return send(res, 200, [
          { id: 101, name: "Physics 101" },
          { id: 102, name: "Old course", access_restricted_by_date: true },
        ]);
      if (p === "/api/v1/courses/101/assignments")
        return send(res, 200, [
          {
            id: 7,
            name: "Lab report 3",
            due_at: "2026-12-20T23:59:00Z",
            html_url: `${base}/courses/101/assignments/7`,
            submission_types: ["online_upload"],
            submission: {
              submitted_at: state.canvas.length ? "2026-12-15T10:00:00Z" : null,
            },
          },
          {
            id: 8,
            name: "Reading quiz",
            due_at: null,
            html_url: `${base}/courses/101/assignments/8`,
            submission_types: ["online_quiz"],
          },
        ]);
      if (
        p === "/api/v1/courses/101/assignments/7/submissions/self/files" &&
        req.method === "POST"
      ) {
        const ask = JSON.parse(body.toString() || "{}");
        if (ask.content_type !== "application/pdf" || !ask.size)
          return send(res, 400, { error: "bad file" });
        return send(res, 200, {
          upload_url: `${base}/files/upload-slot`,
          upload_params: { key: "slot-1", filename: ask.name },
        });
      }
      if (
        p === "/api/v1/courses/101/assignments/7/submissions" &&
        req.method === "POST"
      ) {
        const form = new URLSearchParams(body.toString());
        state.canvas.push({
          type: form.get("submission[submission_type]"),
          fileIds: form.getAll("submission[file_ids][]"),
          comment: form.get("comment[text_comment]"),
        });
        return send(res, 201, { id: 900 });
      }
      return send(res, 404, { errors: [{ message: "not found" }] });
    }
    if (p === "/files/upload-slot" && req.method === "POST") {
      const u = upload(body);
      state.uploads.push({
        to: "canvas",
        ...u,
        key: /name="key"\r\n\r\n([^\r]+)/.exec(body.toString("latin1"))?.[1],
      });
      return send(res, 201, { id: 55, display_name: u.name });
    }

    // ---------------------------------------------------------------- Moodle
    if (p === "/moodle/webservice/upload.php" && req.method === "POST") {
      if (!body.includes(Buffer.from(MOODLE_TOKEN)))
        return send(res, 200, { error: "Invalid token" });
      state.uploads.push({ to: "moodle", ...upload(body) });
      return send(res, 200, [{ itemid: 777, filename: upload(body).name }]);
    }
    if (p === "/moodle/webservice/rest/server.php") {
      const form = new URLSearchParams(body.toString());
      if (form.get("wstoken") !== MOODLE_TOKEN)
        return send(res, 200, {
          exception: "moodle_exception",
          errorcode: "invalidtoken",
          message: "Invalid token",
        });
      switch (form.get("wsfunction")) {
        case "core_webservice_get_site_info":
          return send(res, 200, {
            userid: 5,
            fullname: "Ada Lovelace",
            sitename: "School",
          });
        case "core_enrol_get_users_courses":
          return send(
            res,
            200,
            form.get("userid") === "5"
              ? [{ id: 201, fullname: "Biology", visible: 1 }]
              : [],
          );
        case "mod_assign_get_assignments":
          return send(res, 200, {
            courses: [
              {
                assignments: [
                  {
                    id: 31,
                    cmid: 91,
                    name: "Cell diagram",
                    duedate: 1797811200,
                    configs: [
                      {
                        plugin: "file",
                        subtype: "assignsubmission",
                        name: "enabled",
                        value: "1",
                      },
                    ],
                  },
                ],
              },
            ],
          });
        case "mod_assign_get_submission_status":
          return send(res, 200, {
            lastattempt: {
              submission: {
                status: state.moodle.some((m) => m.graded)
                  ? "submitted"
                  : "new",
              },
            },
          });
        case "mod_assign_save_submission":
          state.moodle.push({
            assignment: form.get("assignmentid"),
            itemid: form.get("plugindata[files_filemanager]"),
          });
          return send(res, 200, []);
        case "mod_assign_submit_for_grading":
          state.moodle.at(-1).graded =
            form.get("acceptsubmissionstatement") === "1";
          return send(res, 200, []);
      }
      return send(res, 200, {
        exception: "x",
        errorcode: "unknown",
        message: "Unknown function",
      });
    }
    send(res, 404, { error: "not found" });
  });
  return new Promise((resolve) =>
    server.listen(port, () => resolve({ server, base, state })),
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { base } = await startMockLms();
  console.log(`mock Canvas at ${base}, Moodle at ${base}/moodle`);
}
