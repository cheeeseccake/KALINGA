/**
 * Safely parses JSON from a fetch Response without surfacing raw SyntaxErrors
 * when an upstream proxy or static host returns plain text or HTML.
 */
export async function readJsonResponse<T = Record<string, unknown>>(
  response: Response,
  fallbackError = 'The server returned an unexpected response.',
): Promise<T> {
  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();

  if (!text.trim()) {
    if (!response.ok) {
      throw new Error(
        response.status === 404
          ? 'The KALINGA API endpoint could not be reached. Please confirm the full-stack server is running.'
          : `${fallbackError} (HTTP ${response.status})`,
      );
    }
    return {} as T;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    if (response.status === 404 || /the page could not be found/i.test(text)) {
      throw new Error(
        'The KALINGA API endpoint could not be reached (HTTP 404). Make sure the app is running with its full-stack backend server.',
      );
    }
    if (contentType.includes('text/html') || text.trimStart().startsWith('<')) {
      throw new Error(
        `The server returned an HTML page instead of JSON (HTTP ${response.status}). Please refresh or try again shortly.`,
      );
    }
    throw new Error(`${fallbackError} (HTTP ${response.status})`);
  }

  if (!response.ok) {
    const errMessage =
      typeof parsed === 'object' &&
      parsed !== null &&
      'error' in parsed &&
      typeof (parsed as { error: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `${fallbackError} (HTTP ${response.status})`;
    throw new Error(errMessage);
  }

  return parsed as T;
}

/**
 * Best-effort JSON error extractor that never throws a SyntaxError.
 */
export async function readJsonSafely<T = Record<string, unknown>>(
  response: Response,
): Promise<T | null> {
  try {
    const text = await response.text();
    if (!text.trim()) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
