export interface ParsedApiResponse<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T | null;
  errorMessage: string | null;
  errorCode?: string;
  retryable?: boolean;
}

/**
 * Safely parses JSON from backend API responses without throwing misleading
 * SyntaxErrors when a hosting layer (e.g., Vercel 404/413/504) returns HTML/text.
 */
export async function parseJsonResponse<T = Record<string, unknown>>(
  res: Response,
  fallbackAction = 'API request',
): Promise<ParsedApiResponse<T>> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const rawText = await res.text();

  if (contentType.includes('application/json')) {
    try {
      const parsed = JSON.parse(rawText) as T & {
        error?: string;
        code?: string;
        retryable?: boolean;
      };
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          data: parsed,
          errorMessage:
            parsed?.error || `${fallbackAction} failed (HTTP ${res.status}).`,
          errorCode: parsed?.code || `HTTP_${res.status}`,
          retryable: parsed?.retryable ?? res.status >= 500,
        };
      }
      return {
        ok: true,
        status: res.status,
        data: parsed,
        errorMessage: null,
      };
    } catch {
      return {
        ok: false,
        status: res.status,
        data: null,
        errorMessage: `${fallbackAction} returned malformed JSON (HTTP ${res.status}).`,
        errorCode: 'MALFORMED_JSON',
        retryable: true,
      };
    }
  }

  // Non-JSON response (commonly Vercel 404 HTML, 413 Payload Too Large, or 504 Timeout)
  if (res.status === 413) {
    return {
      ok: false,
      status: 413,
      data: null,
      errorMessage:
        'Uploaded audio payload exceeded the 4.5 MB serverless upload limit (HTTP 413). Use shorter or MP3-compressed voice samples.',
      errorCode: 'PAYLOAD_TOO_LARGE',
      retryable: false,
    };
  }

  if (res.status === 404) {
    return {
      ok: false,
      status: 404,
      data: null,
      errorMessage:
        'Backend API route returned HTTP 404 (HTML instead of JSON). Verify Vercel Serverless Functions (/api/index.ts and vercel.json) are deployed.',
      errorCode: 'API_NOT_DEPLOYED',
      retryable: false,
    };
  }

  if (res.status === 504) {
    return {
      ok: false,
      status: 504,
      data: null,
      errorMessage:
        'The server request timed out (HTTP 504). Try shorter audio sections or retry.',
      errorCode: 'GATEWAY_TIMEOUT',
      retryable: true,
    };
  }

  const snippet = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
  return {
    ok: false,
    status: res.status,
    data: null,
    errorMessage: `${fallbackAction} returned unexpected HTTP ${res.status} (${contentType || 'non-JSON'})${snippet ? `: ${snippet}` : ''}`,
    errorCode: `HTTP_${res.status}`,
    retryable: res.status >= 500,
  };
}
