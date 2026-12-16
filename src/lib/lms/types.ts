/** What the hand-in dialog lists and sends, the same for every platform. */
export type LmsProvider = "canvas" | "moodle";
export type LmsCourse = { id: string; name: string };
export type LmsAssignment = {
  id: string;
  name: string;
  /** ISO, or null when there's no due date. */
  dueAt: string | null;
  /** The assignment's page on the platform. */
  url: string;
  /** Whether it takes uploaded files (some only take text or a link). */
  takesFiles: boolean;
  /** Already handed in. */
  submitted: boolean;
};
export type HandinFile = { name: string; type: string; bytes: Uint8Array };

export interface LmsClient {
  /** Who the token signs in as (also checks the token works). */
  whoAmI(): Promise<string>;
  courses(): Promise<LmsCourse[]>;
  assignments(courseId: string): Promise<LmsAssignment[]>;
  /** Hand the file in, with a comment for the teacher. Returns the assignment's page. */
  submit(
    courseId: string,
    assignmentId: string,
    file: HandinFile,
    comment: string,
  ): Promise<string>;
}
