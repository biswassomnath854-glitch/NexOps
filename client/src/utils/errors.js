/**
 * Normalizes and extracts user-friendly error details from backend or network errors.
 * Backend responses follow: { success: false, message: string, code?: string, errors?: Array<{ field: string, message: string }> }
 */

export function parseApiError(error) {
  if (!error) {
    return {
      message: 'An unknown error occurred.',
      code: 'UNKNOWN_ERROR',
      status: 500,
      fieldErrors: {},
    }
  }

  // Axios response error
  if (error.response) {
    const data = error.response.data || {}
    const status = error.response.status

    const message =
      data.message ||
      (status === 401
        ? 'Session expired. Please sign in again.'
        : status === 403
        ? 'You do not have permission to perform this action.'
        : status === 404
        ? 'The requested resource was not found.'
        : status >= 500
        ? 'An internal server error occurred. Please try again later.'
        : 'An error occurred while processing your request.')

    const code = data.code || `HTTP_${status}`

    // Format field-level validation errors into a key-value dictionary { [fieldName]: string }
    const fieldErrors = {}
    if (Array.isArray(data.errors)) {
      data.errors.forEach((item, index) => {
        if (typeof item === 'object' && item !== null && item.field && item.message) {
          fieldErrors[item.field] = item.message
        } else if (typeof item === 'string') {
          fieldErrors[`error_${index}`] = item
        }
      })
    }

    return {
      message,
      code,
      status,
      fieldErrors,
      raw: data,
      response: error.response,
    }
  }

  // Network or timeout errors
  if (error.request) {
    return {
      message: 'Unable to connect to SB Pvt. Ltd. server. Please check your network connection.',
      code: 'NETWORK_ERROR',
      status: 0,
      fieldErrors: {},
      request: error.request,
    }
  }

  // JavaScript runtime error
  return {
    message: error.message || 'An unexpected client-side error occurred.',
    code: 'CLIENT_ERROR',
    status: 0,
    fieldErrors: {},
  }
}

/**
 * Extracts a meaningful error message when an Axios blob download request fails
 * and the server returns a JSON error payload inside a Blob.
 */
export async function extractBlobErrorMessage(
  error,
  fallback = 'Failed to download document. Please try again.'
) {
  const errorBlob =
    error instanceof Blob
      ? error
      : error?.response?.data instanceof Blob
      ? error.response.data
      : error?.raw instanceof Blob
      ? error.raw
      : null

  if (errorBlob && typeof errorBlob.text === 'function') {
    try {
      const text = await errorBlob.text()
      if (text) {
        const parsed = JSON.parse(text)
        if (parsed?.message) {
          return parsed.message
        }
      }
    } catch {
      // Not a JSON blob; fall through to standard error message
    }
  }

  return error?.message || error?.response?.data?.message || fallback
}
