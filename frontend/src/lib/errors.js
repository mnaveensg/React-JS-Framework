import axios from 'axios';
import { API_ERROR_CODES } from '@/config/constants';

/** Single error type for every failed API call, so UI code never inspects raw Axios errors. */
export class ApiError extends Error {
  constructor(status, code, message, details = [], requestId) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
    this.name = 'ApiError';
  }

  /** Field-level validation messages keyed by form field name. */
  get fieldErrors() {
    return Object.fromEntries(this.details.map((issue) => [issue.path, issue.message]));
  }
}

const isFieldIssue = (value) => typeof value === 'object' && value !== null && 'path' in value && 'message' in value;

export const toApiError = (error) => {
  if (error instanceof ApiError) return error;
  if (axios.isAxiosError(error)) {
    const body = error.response?.data?.error;
    if (!error.response) {
      return new ApiError(0, API_ERROR_CODES.networkError, 'Network error');
    }
    return new ApiError(
      error.response.status,
      body?.code ?? 'UNKNOWN',
      body?.message ?? error.message,
      Array.isArray(body?.details) ? body.details.filter(isFieldIssue) : [],
      body?.requestId,
    );
  }
  return new ApiError(0, 'UNKNOWN', error instanceof Error ? error.message : 'Unexpected error');
};
