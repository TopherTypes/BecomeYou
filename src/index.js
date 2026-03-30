/**
 * Cloudflare Workers request handler for BecomeYou sync
 * Implements three endpoints:
 * - POST /sync: Push data to cloud
 * - GET /sync: Pull data from cloud
 * - DELETE /sync: Opt-out of sync
 */

import { extractAndValidateSyncKey, validateSyncRequest } from './validation.js';
import { getUserData, putUserData, deleteUserData } from './kv-operations.js';

// Rate limiting: simple in-memory counter (resets on worker restart)
const requestCounts = new Map();
const RATE_LIMIT = 100; // requests per minute
const RATE_WINDOW = 60000; // 1 minute in ms

/**
 * Check if request exceeds rate limit
 */
function checkRateLimit(key) {
  const now = Date.now();
  const count = requestCounts.get(key) || [];

  // Remove old entries outside the window
  const recentRequests = count.filter(time => now - time < RATE_WINDOW);

  if (recentRequests.length >= RATE_LIMIT) {
    return false; // Rate limited
  }

  recentRequests.push(now);
  requestCounts.set(key, recentRequests);
  return true;
}

/**
 * Create CORS headers
 */
function getCorsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': 'application/json'
  };
}

/**
 * Create error response
 */
function errorResponse(message, status = 400) {
  return new Response(
    JSON.stringify({
      success: false,
      error: message
    }),
    {
      status,
      headers: getCorsHeaders()
    }
  );
}

/**
 * Create success response
 */
function successResponse(data, status = 200) {
  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: getCorsHeaders()
    }
  );
}

/**
 * Handle OPTIONS request (CORS preflight)
 */
function handleOptions() {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders()
  });
}

/**
 * Handle GET /sync - Pull data from cloud
 */
async function handleGet(request, env) {
  const authHeader = request.headers.get('Authorization');
  const validation = extractAndValidateSyncKey(authHeader);

  if (!validation.valid) {
    return errorResponse(validation.error, 401);
  }

  const syncKey = validation.syncKey;

  // Rate limiting
  if (!checkRateLimit(syncKey)) {
    return errorResponse('Rate limited: too many requests', 429);
  }

  const result = await getUserData(env.USER_DATA, syncKey);

  if (!result.success) {
    return errorResponse(result.error, result.status);
  }

  return successResponse({
    success: true,
    data: result.data,
    lastModified: result.lastModified,
    serverVersion: result.serverVersion,
    hasNewerData: false
  });
}

/**
 * Handle POST /sync - Push data to cloud
 */
async function handlePost(request, env) {
  const authHeader = request.headers.get('Authorization');
  const validation = extractAndValidateSyncKey(authHeader);

  if (!validation.valid) {
    return errorResponse(validation.error, 401);
  }

  const syncKey = validation.syncKey;

  // Rate limiting
  if (!checkRateLimit(syncKey)) {
    return errorResponse('Rate limited: too many requests', 429);
  }

  // Parse request body
  let body;
  try {
    const text = await request.text();

    // Check payload size (5MB limit)
    if (text.length > 5 * 1024 * 1024) {
      return errorResponse('Payload too large (max 5MB)', 413);
    }

    body = JSON.parse(text);
  } catch (error) {
    return errorResponse('Invalid JSON in request body', 400);
  }

  // Validate request format
  const requestValidation = validateSyncRequest(body);
  if (!requestValidation.valid) {
    return errorResponse(requestValidation.error, 400);
  }

  // Verify syncKey matches
  if (body.data.syncKey !== syncKey) {
    return errorResponse('SyncKey mismatch', 401);
  }

  // Put data (handles conflict detection)
  const result = await putUserData(
    env.USER_DATA,
    syncKey,
    body.data,
    body.lastModified
  );

  if (result.conflict) {
    return successResponse({
      success: false,
      error: result.error,
      data: result.data,
      conflict: true,
      nextSyncIn: 300
    }, 409);
  }

  if (!result.success) {
    return errorResponse(result.error, result.status);
  }

  return successResponse({
    success: true,
    message: 'Data synchronized',
    serverTimestamp: new Date().toISOString(),
    serverVersion: result.serverVersion,
    nextSyncIn: 300
  }, 200);
}

/**
 * Handle DELETE /sync - Opt-out of sync
 */
async function handleDelete(request, env) {
  const authHeader = request.headers.get('Authorization');
  const validation = extractAndValidateSyncKey(authHeader);

  if (!validation.valid) {
    return errorResponse(validation.error, 401);
  }

  const syncKey = validation.syncKey;

  // Rate limiting
  if (!checkRateLimit(syncKey)) {
    return errorResponse('Rate limited: too many requests', 429);
  }

  const result = await deleteUserData(env.USER_DATA, syncKey);

  if (!result.success) {
    return errorResponse(result.error, result.status);
  }

  return successResponse({
    success: true,
    message: 'Sync data deleted'
  });
}

/**
 * Main request handler
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Only handle /sync endpoint
    if (!path.startsWith('/sync')) {
      return errorResponse('Not found', 404);
    }

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return handleOptions();
    }

    try {
      switch (request.method) {
        case 'GET':
          return await handleGet(request, env);
        case 'POST':
          return await handlePost(request, env);
        case 'DELETE':
          return await handleDelete(request, env);
        default:
          return errorResponse('Method not allowed', 405);
      }
    } catch (error) {
      console.error('Unhandled error:', error);
      return errorResponse('Internal server error', 500);
    }
  }
};
