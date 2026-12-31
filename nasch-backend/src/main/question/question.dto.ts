import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { QuestionStatus } from 'src/generated/prisma';
import { ANSWER_MAX, QUESTION_MAX, QUESTION_MIN } from './question-rules';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** Plain text only: it is rendered as text, never as HTML. */
export class AskQuestionDto {
  @trim()
  @IsString()
  @MinLength(QUESTION_MIN, {
    message: `Write at least ${QUESTION_MIN} characters`,
  })
  @MaxLength(QUESTION_MAX)
  question: string;
}

export class AnswerQuestionDto {
  @trim()
  @IsString()
  @MinLength(2, { message: 'Write the answer' })
  @MaxLength(ANSWER_MAX)
  answer: string;
}

/** An entry staff write themselves; it shows at once. */
export class CreateFaqDto {
  @IsUUID() productId: string;
  @trim()
  @IsString()
  @MinLength(QUESTION_MIN, {
    message: `Write at least ${QUESTION_MIN} characters`,
  })
  @MaxLength(QUESTION_MAX)
  question: string;
  @trim()
  @IsString()
  @MinLength(2, { message: 'Write the answer' })
  @MaxLength(ANSWER_MAX)
  answer: string;
}

export class AdminQuestionQueryDto {
  @IsOptional() @IsEnum(QuestionStatus) status?: QuestionStatus;
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageNumber?: number;
}
