import { z } from "zod";

/**
 * Mirrors the backend's AskQuestionDto / AnswerQuestionDto / CreateFaqDto
 * (D-90). Customer-form messages are keys into `messages.questions.errors`.
 */
export const QUESTION_MIN = 10;
export const QUESTION_MAX = 500;
export const ANSWER_MAX = 2000;

export const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(QUESTION_MIN, "short")
    .max(QUESTION_MAX, "long"),
});
export type AskValues = z.infer<typeof askSchema>;

/** Console: an answer, and a staff-written entry. Plain console wording. */
export const answerSchema = z
  .string()
  .trim()
  .min(2, "Write the answer")
  .max(ANSWER_MAX, `Keep the answer under ${ANSWER_MAX} characters`);

export const faqSchema = z.object({
  question: z
    .string()
    .trim()
    .min(QUESTION_MIN, `Write at least ${QUESTION_MIN} characters`)
    .max(QUESTION_MAX, `Keep the question under ${QUESTION_MAX} characters`),
  answer: answerSchema,
});
