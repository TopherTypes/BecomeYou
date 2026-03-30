/**
 * Cloudflare KV operations for BecomeYou sync
 * Handles all read/write operations to the KV store
 */

import { validateData } from './validation.js';

/**
 * Get user data from KV store
 * @param {KVNamespace} kv - Cloudflare KV namespace binding
 * @param {string} syncKey - User's UUID
 * @returns {Promise<{success: boolean, data?: object, error?: string, status: number}>}
 */
export async function getUserData(kv, syncKey) {
  try {
    const kvKey = `user:${syncKey}`;
    const stored = await kv.get(kvKey, 'json');

    if (!stored) {
      return {
        success: false,
        error: 'No data found for this syncKey',
        status: 404
      };
    }

    // Verify stored data is valid
    if (!validateData(stored.data)) {
      return {
        success: false,
        error: 'Stored data is corrupted or invalid',
        status: 500
      };
    }

    return {
      success: true,
      data: stored.data,
      lastModified: stored.lastModified,
      serverVersion: stored.serverVersion,
      status: 200
    };
  } catch (error) {
    console.error('KV get error:', error);
    return {
      success: false,
      error: 'Server error reading data',
      status: 500
    };
  }
}

/**
 * Put (create or update) user data in KV store
 * Implements last-write-wins conflict resolution
 * @param {KVNamespace} kv - Cloudflare KV namespace binding
 * @param {string} syncKey - User's UUID
 * @param {object} data - Complete BecomeYou data object
 * @param {string} clientLastModified - Client's lastModified timestamp
 * @returns {Promise<{success: boolean, data?: object, error?: string, status: number, conflict?: boolean}>}
 */
export async function putUserData(kv, syncKey, data, clientLastModified) {
  try {
    const kvKey = `user:${syncKey}`;

    // Check if data already exists (for conflict detection)
    const existing = await kv.get(kvKey, 'json');

    if (existing) {
      const existingTime = new Date(existing.lastModified);
      const clientTime = new Date(clientLastModified);

      // If remote is significantly newer (> 30 seconds), return conflict
      if (existingTime > clientTime && (existingTime - clientTime) > 30000) {
        return {
          success: false,
          error: 'Conflict: Remote data is newer',
          data: existing.data,
          status: 409,
          conflict: true
        };
      }
    }

    // Validate incoming data
    if (!validateData(data)) {
      return {
        success: false,
        error: 'Invalid data schema',
        status: 400
      };
    }

    // Prepare data for storage
    const serverVersion = Math.floor(Date.now() / 1000);
    const storedData = {
      syncKey: data.syncKey,
      data: data,
      lastModified: clientLastModified,
      serverVersion: serverVersion,
      serverTimestamp: new Date().toISOString(),
      syncHistory: (existing?.syncHistory || []).slice(-9).concat({
        timestamp: new Date().toISOString(),
        action: 'push',
        serverVersion: serverVersion
      })
    };

    // Store in KV
    // TTL: 63072000 seconds = 2 years (no automatic expiration)
    await kv.put(kvKey, JSON.stringify(storedData), {
      expirationTtl: 63072000
    });

    return {
      success: true,
      data: data,
      serverVersion: serverVersion,
      status: 200
    };
  } catch (error) {
    console.error('KV put error:', error);
    return {
      success: false,
      error: 'Server error storing data',
      status: 500
    };
  }
}

/**
 * Delete user data from KV store (opt-out of sync)
 * @param {KVNamespace} kv - Cloudflare KV namespace binding
 * @param {string} syncKey - User's UUID
 * @returns {Promise<{success: boolean, error?: string, status: number}>}
 */
export async function deleteUserData(kv, syncKey) {
  try {
    const kvKey = `user:${syncKey}`;
    await kv.delete(kvKey);

    return {
      success: true,
      status: 200
    };
  } catch (error) {
    console.error('KV delete error:', error);
    return {
      success: false,
      error: 'Server error deleting data',
      status: 500
    };
  }
}

/**
 * Check if a syncKey has any stored data
 * @param {KVNamespace} kv - Cloudflare KV namespace binding
 * @param {string} syncKey - User's UUID
 * @returns {Promise<boolean>}
 */
export async function hasUserData(kv, syncKey) {
  try {
    const kvKey = `user:${syncKey}`;
    const data = await kv.get(kvKey);
    return data !== null;
  } catch (error) {
    console.error('KV check error:', error);
    return false;
  }
}
