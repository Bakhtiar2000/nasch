import { Response } from 'express';

const sendResponse = <T>(
  res: Response,
  jsonData: {
    statusCode: number;
    success: boolean;
    message: string;
    meta?: ResponseMeta;
    data: T | null | undefined;
  },
) => {
  res.status(jsonData.statusCode).json({
    statusCode: jsonData.statusCode,
    success: jsonData.success,
    message: jsonData.message,
    meta: jsonData.meta ?? undefined,
    // Always present, and `null` when there is nothing: `x || null || undefined`
    // dropped the key for null and turned 0, false and "" into nothing, so a
    // client reading `.data` got the whole envelope instead (a shopper with no
    // review was shown "Your review: NaN stars").
    data: jsonData.data ?? null,
  });
};

export default sendResponse;

export interface ResponseMeta {
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  totalCount: number;
}

export interface ApiResponse<T> {
  statusCode: number;
  success: boolean;
  message: string;
  meta?: ResponseMeta;
  data: T | null;
}
