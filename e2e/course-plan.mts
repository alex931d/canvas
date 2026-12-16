// Prints a course's lessons as JSON (for end-to-end tests that set up
// progress): each lesson's id, whether it's a chapter test, and where its
// quiz is and how many questions it has.
//   npx tsx e2e/course-plan.mts javascript
import { courseById } from "../src/lib/learn/catalog";

const course = courseById(process.argv[2] ?? "");
if (!course) throw new Error(`No such course: ${process.argv[2]}`);
console.log(
  JSON.stringify(
    course.lessons.map((l) => {
      const quizAt = l.steps.findIndex((s) => s.kind === "quiz");
      const quiz = l.steps[quizAt];
      return {
        id: l.id,
        test: !!l.test,
        steps: l.steps.length,
        quizAt,
        questions: quiz?.kind === "quiz" ? quiz.questions.length : 0,
      };
    }),
  ),
);
