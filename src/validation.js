/**
 * Server-side data validation for BecomeYou sync
 * Mirrors the schema validation from data-manager.js
 */

const VALID_CATEGORIES = [
  'Physical',
  'Mental',
  'Creative',
  'Professional',
  'Social',
  'Emotional',
  'Philosophical'
];

/**
 * Validate if a string is a valid UUID v4
 */
function isValidUUID(uuid) {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
}

/**
 * Validate a single focus object
 */
function validateFocus(focus) {
  if (!focus || typeof focus !== 'object') return false;
  if (typeof focus.id !== 'string' || !focus.id.trim()) return false;
  if (typeof focus.name !== 'string' || !focus.name.trim()) return false;
  if (typeof focus.temperature !== 'number' || focus.temperature < 0 || focus.temperature > 100) return false;
  if (typeof focus.state !== 'string' || !['warm', 'cold'].includes(focus.state)) return false;
  if (typeof focus.weight !== 'number' || focus.weight < 0 || focus.weight > 100) return false;
  if (!Array.isArray(focus.history) || !focus.history.every(h => typeof h === 'number')) return false;
  if (focus.lastUpdated && typeof focus.lastUpdated !== 'string') return false;

  return true;
}

/**
 * Validate a single category object
 */
function validateCategory(category) {
  if (!category || typeof category !== 'object') return false;
  if (typeof category.name !== 'string' || !VALID_CATEGORIES.includes(category.name)) return false;
  if (!Array.isArray(category.foci) || category.foci.length === 0 || category.foci.length > 5) return false;
  if (!category.foci.every(validateFocus)) return false;
  if (typeof category.temperature !== 'number' || category.temperature < 0 || category.temperature > 100) return false;
  if (category.lastUpdated && typeof category.lastUpdated !== 'string') return false;

  return true;
}

/**
 * Validate a single check-in object
 */
function validateCheckIn(checkIn) {
  if (!checkIn || typeof checkIn !== 'object') return false;
  if (typeof checkIn.id !== 'string' || !checkIn.id.trim()) return false;
  if (typeof checkIn.categoryId !== 'string' || !checkIn.categoryId.trim()) return false;
  if (typeof checkIn.focusId !== 'string' || !checkIn.focusId.trim()) return false;
  if (typeof checkIn.strength !== 'string' || !['small', 'medium', 'strong'].includes(checkIn.strength)) return false;
  if (typeof checkIn.points !== 'number' || checkIn.points < 0) return false;
  if (typeof checkIn.note !== 'string') return false;
  if (typeof checkIn.timestamp !== 'string') return false;

  // Validate timestamp is ISO-8601
  if (isNaN(new Date(checkIn.timestamp).getTime())) return false;

  return true;
}

/**
 * Validate the complete BecomeYou data object
 */
export function validateData(data) {
  if (!data || typeof data !== 'object') return false;

  // Validate syncKey
  if (typeof data.syncKey !== 'string' || !isValidUUID(data.syncKey)) return false;

  // Validate version
  if (typeof data.version !== 'string') return false;

  // Validate lastModified timestamp
  if (typeof data.lastModified !== 'string') return false;
  if (isNaN(new Date(data.lastModified).getTime())) return false;

  // Validate categories
  if (!Array.isArray(data.categories) || data.categories.length !== 7) return false;
  if (!data.categories.every(validateCategory)) return false;

  // Validate check-ins
  if (!Array.isArray(data.checkins)) return false;
  if (!data.checkins.every(validateCheckIn)) return false;

  // Validate onboarding status
  if (typeof data.onboardingComplete !== 'boolean') return false;

  return true;
}

/**
 * Validate a sync request payload
 */
export function validateSyncRequest(body) {
  if (!body || typeof body !== 'object') return { valid: false, error: 'Invalid request body' };

  if (!body.data) {
    return { valid: false, error: 'Missing data field' };
  }

  if (!validateData(body.data)) {
    return { valid: false, error: 'Invalid data schema' };
  }

  if (typeof body.lastModified !== 'string') {
    return { valid: false, error: 'Missing lastModified timestamp' };
  }

  if (isNaN(new Date(body.lastModified).getTime())) {
    return { valid: false, error: 'Invalid lastModified timestamp' };
  }

  if (typeof body.clientVersion !== 'number') {
    return { valid: false, error: 'Missing or invalid clientVersion' };
  }

  return { valid: true };
}

/**
 * Validate Bearer token format and extract sync key
 */
export function extractAndValidateSyncKey(authHeader) {
  if (!authHeader || typeof authHeader !== 'string') {
    return { valid: false, syncKey: null, error: 'Missing Authorization header' };
  }

  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { valid: false, syncKey: null, error: 'Invalid Authorization header format' };
  }

  const syncKey = match[1];
  if (!isValidUUID(syncKey)) {
    return { valid: false, syncKey: null, error: 'Invalid syncKey format' };
  }

  return { valid: true, syncKey, error: null };
}

/**
 * Calculate SHA-256 checksum of data for conflict detection
 * (simplified for now, actual implementation would use crypto API)
 */
export function calculateChecksum(data) {
  return JSON.stringify(data).length.toString() +
         JSON.stringify(data).charCodeAt(0).toString();
}
