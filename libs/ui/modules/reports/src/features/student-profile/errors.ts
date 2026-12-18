import { ApiError } from '@outcometrik/api';

export function studentProfileErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return 'Your session expired. Sign in again to view your published outcomes.';
    }
    if (error.kind === 'forbidden' || error.status === 404) {
      return 'This published outcome snapshot is not available for your account.';
    }
    if (error.kind === 'unavailable') {
      return 'Unable to reach the server. Try again in a moment.';
    }
  }
  return 'Unable to load your published outcome profile right now.';
}
