/**
 * SyncManager - Cross-device synchronization (Phase 2)
 * Implements multi-device sync via Cloudflare Workers
 * Features: Push/pull, conflict resolution, cross-tab sync, offline resilience
 */

class SyncManager {
  constructor() {
    this.CLOUDFLARE_ENDPOINT = 'https://becoming-you.christopher-d-ramshaw.workers.dev/sync';
    this.syncEnabled = false; // Disabled by default (Phase 1 behavior)
    this.lastSyncTime = null;
    this.syncInProgress = false;
    this.retryCount = 0;
    this.MAX_RETRIES = 4;
    this.SYNC_COOLDOWN = 300000; // 5 minutes in ms
    this.REQUEST_TIMEOUT = 10000; // 10 seconds
    this.syncInterval = null;
    this.debouncePushTimer = null;
    this.DEBOUNCE_DELAY = 5000; // 5 seconds
    this.lastPushChecksum = null;
  }

  /**
   * Make authenticated request to Cloudflare Workers
   * Includes retry logic and timeout handling
   */
  async _makeRequest(method, syncKey, body = null) {
    const options = {
      method: method,
      headers: {
        'Authorization': `Bearer ${syncKey}`,
        'Content-Type': 'application/json'
      }
    };

    if (body) {
      options.body = JSON.stringify(body);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.REQUEST_TIMEOUT);

    try {
      const response = await fetch(this.CLOUDFLARE_ENDPOINT, {
        ...options,
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      const data = await response.json();

      return {
        status: response.status,
        ok: response.ok,
        data: data
      };
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  }

  /**
   * Calculate simple checksum of data to detect changes
   */
  _calculateChecksum(data) {
    const json = JSON.stringify(data);
    return Math.abs(json.split('').reduce((a, b) => {
      a = ((a << 5) - a) + b.charCodeAt(0);
      return a & a; // Convert to 32bit integer
    }, 0)).toString(16);
  }

  /**
   * Handle sync errors with retry logic
   */
  async _handleSyncError(error, operation) {
    const isNetworkError = error instanceof TypeError;

    if (isNetworkError && this.retryCount < this.MAX_RETRIES) {
      this.retryCount++;
      const backoffMs = Math.pow(2, this.retryCount - 1) * 1000; // 1s, 2s, 4s, 8s
      console.log(`[SYNC] ${operation} failed, retrying in ${backoffMs}ms...`);

      await new Promise(resolve => setTimeout(resolve, backoffMs));
      return null; // Indicate retry
    }

    console.error(`[SYNC] ${operation} failed after ${this.retryCount} retries:`, error);
    return false;
  }

  /**
   * Check if enough time has passed since last sync
   */
  _shouldSync() {
    if (!this.lastSyncTime) return true;
    return (Date.now() - this.lastSyncTime) >= this.SYNC_COOLDOWN;
  }

  /**
   * Debounce push operations (batch rapid changes)
   */
  debouncedPush(syncKey, data) {
    if (this.debouncePushTimer) {
      clearTimeout(this.debouncePushTimer);
    }

    this.debouncePushTimer = setTimeout(() => {
      this.pushToCloud(syncKey, data);
    }, this.DEBOUNCE_DELAY);
  }

  /**
   * Push user data to cloud
   * Handles retries, debouncing, and conflict detection
   */
  async pushToCloud(syncKey, data) {
    if (!this.syncEnabled) return false;
    if (this.syncInProgress) return false;

    // Check if data has actually changed (checksum)
    const currentChecksum = this._calculateChecksum(data);
    if (currentChecksum === this.lastPushChecksum) {
      console.log('[SYNC] Data unchanged, skipping push');
      return true;
    }

    // Check cooldown
    if (!this._shouldSync()) {
      console.log('[SYNC] Push in cooldown, queuing for later');
      this.debouncedPush(syncKey, data);
      return false;
    }

    this.syncInProgress = true;
    this.retryCount = 0;

    try {
      while (this.retryCount <= this.MAX_RETRIES) {
        try {
          const response = await this._makeRequest('POST', syncKey, {
            data: data,
            lastModified: data.lastModified,
            clientVersion: this._getDataVersion(data)
          });

          if (response.status === 409) {
            // Conflict detected
            console.log('[SYNC] Conflict detected during push');
            window.dispatchEvent(new CustomEvent('sync-conflict', {
              detail: { localData: data, remoteData: response.data.data }
            }));
            this.syncInProgress = false;
            return { conflict: true, remote: response.data.data };
          }

          if (response.ok) {
            this.lastSyncTime = Date.now();
            this.lastPushChecksum = currentChecksum;
            console.log('[SYNC] Push successful');

            window.dispatchEvent(new CustomEvent('sync-complete', {
              detail: { operation: 'push' }
            }));

            this.syncInProgress = false;
            return true;
          }

          if (response.status === 401) {
            console.error('[SYNC] Unauthorized - invalid syncKey');
            this.syncInProgress = false;
            return false;
          }

          if (response.status === 400) {
            console.error('[SYNC] Bad request - invalid data');
            this.syncInProgress = false;
            return false;
          }

          if (response.status === 413) {
            console.error('[SYNC] Payload too large');
            this.syncInProgress = false;
            return false;
          }

          // Server error (500, etc.) - retry
          if (response.status >= 500) {
            const result = await this._handleSyncError(
              new Error(`Server error: ${response.status}`),
              'push'
            );
            if (result === null) continue; // Retry
            return result;
          }

          return false;
        } catch (error) {
          const result = await this._handleSyncError(error, 'push');
          if (result === null) continue; // Retry
          return result;
        }
      }

      return false;
    } finally {
      this.syncInProgress = false;
    }
  }

  /**
   * Pull user data from cloud
   * Compares timestamps before downloading to save bandwidth
   */
  async pullFromCloud(syncKey, localData) {
    if (!this.syncEnabled) return null;

    this.retryCount = 0;

    while (this.retryCount <= this.MAX_RETRIES) {
      try {
        const response = await this._makeRequest('GET', syncKey);

        if (response.status === 404) {
          console.log('[SYNC] No cloud data found (first sync)');
          return null;
        }

        if (!response.ok && response.status !== 404) {
          // Server error - retry
          if (response.status >= 500) {
            const result = await this._handleSyncError(
              new Error(`Server error: ${response.status}`),
              'pull'
            );
            if (result === null) continue; // Retry
            return null;
          }

          if (response.status === 401) {
            console.error('[SYNC] Unauthorized - invalid syncKey');
            return null;
          }

          return null;
        }

        const remoteData = response.data.data;

        if (remoteData && remoteData.lastModified) {
          const localTime = new Date(localData.lastModified);
          const remoteTime = new Date(remoteData.lastModified);

          if (remoteTime <= localTime) {
            console.log('[SYNC] Local is current, no download needed');
            return null;
          }
        }

        console.log('[SYNC] Pull successful');
        this.lastSyncTime = Date.now();

        window.dispatchEvent(new CustomEvent('sync-complete', {
          detail: { operation: 'pull' }
        }));

        return remoteData;
      } catch (error) {
        const result = await this._handleSyncError(error, 'pull');
        if (result === null) continue; // Retry
        return null;
      }
    }

    return null;
  }

  /**
   * Intelligent merge of check-ins (union by ID)
   */
  _mergeFoci(localFoci, remoteFoci) {
    // For each focus, use the one with more recent lastUpdated
    return localFoci.map((localFocus, idx) => {
      const remoteFocus = remoteFoci[idx];
      if (!remoteFocus) return localFocus;

      const localTime = new Date(localFocus.lastUpdated || 0);
      const remoteTime = new Date(remoteFocus.lastUpdated || 0);

      return remoteTime > localTime ? remoteFocus : localFocus;
    });
  }

  /**
   * Merge check-ins from both local and remote, deduplicating by ID
   */
  _mergeCheckins(localCheckins, remoteCheckins) {
    const allCheckins = [...localCheckins, ...remoteCheckins];
    const checkinsMap = new Map();

    allCheckins.forEach(checkin => {
      if (!checkinsMap.has(checkin.id)) {
        checkinsMap.set(checkin.id, checkin);
      }
    });

    return Array.from(checkinsMap.values())
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  }

  /**
   * Intelligently merge local and remote data
   */
  _intelligentMerge(localData, remoteData) {
    const mergedCategories = localData.categories.map((local, idx) => {
      const remote = remoteData.categories[idx];

      return {
        ...local,
        foci: this._mergeFoci(local.foci, remote.foci),
        temperature: Math.max(local.temperature, remote.temperature),
        lastUpdated: new Date(
          Math.max(
            new Date(local.lastUpdated || 0),
            new Date(remote.lastUpdated || 0)
          )
        ).toISOString()
      };
    });

    const mergedCheckins = this._mergeCheckins(localData.checkins, remoteData.checkins);

    return {
      ...localData,
      categories: mergedCategories,
      checkins: mergedCheckins,
      lastModified: new Date().toISOString()
    };
  }

  /**
   * Resolve conflicts between local and remote data
   * Strategy: Last-write-wins with optional intelligent merge
   */
  async resolveConflict(localData, remoteData) {
    const localTime = new Date(localData.lastModified);
    const remoteTime = new Date(remoteData.lastModified);

    if (remoteTime > localTime) {
      // Remote is newer - try intelligent merge
      const merged = this._intelligentMerge(localData, remoteData);
      return merged;
    }

    // Local is newer or equal
    return localData;
  }

  /**
   * Get data version for sync tracking
   */
  _getDataVersion(data) {
    return new Date(data.lastModified).getTime();
  }

  /**
   * Set up storage listeners for cross-tab sync
   */
  setupStorageListeners() {
    window.addEventListener('storage', (event) => {
      if (event.key === 'becomeyou_data' && !this.syncInProgress) {
        console.log('[SYNC] Data changed in another tab');
        const newData = JSON.parse(event.newValue);
        window.dispatchEvent(new CustomEvent('data-updated', {
          detail: { source: 'storage-event', data: newData }
        }));
      }
    });

    // Sync on tab focus
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.syncEnabled && this._shouldSync()) {
        console.log('[SYNC] App regained focus, syncing...');
        // Will be called by app.js with current data
      }
    });
  }

  /**
   * Enable sync and start periodic syncing
   */
  enableSync() {
    this.syncEnabled = true;
    console.log('[SYNC] Sync enabled');

    // Set up periodic pulls (every 10 minutes if app is open)
    this.syncInterval = setInterval(() => {
      if (this.syncEnabled) {
        console.log('[SYNC] Periodic pull check');
        // App will call pullFromCloud with current data
      }
    }, 600000); // 10 minutes

    window.dispatchEvent(new CustomEvent('sync-enabled'));
  }

  /**
   * Disable sync but preserve cloud data
   */
  disableSync() {
    this.syncEnabled = false;
    console.log('[SYNC] Sync disabled');

    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }

    if (this.debouncePushTimer) {
      clearTimeout(this.debouncePushTimer);
      this.debouncePushTimer = null;
    }

    window.dispatchEvent(new CustomEvent('sync-disabled'));
  }

  /**
   * Full sync protocol
   */
  async syncData(syncKey, localData) {
    if (!this.syncEnabled) return localData;

    try {
      const remote = await this.pullFromCloud(syncKey, localData);

      if (!remote) {
        // No remote data or local is current
        await this.pushToCloud(syncKey, localData);
        return localData;
      }

      // Merge data
      const merged = await this.resolveConflict(localData, remote);

      if (merged !== localData) {
        // Push merged data if it differs from local
        await this.pushToCloud(syncKey, merged);
      }

      return merged;
    } catch (error) {
      console.error('[SYNC] Sync error:', error);
      return localData; // Fall back to local
    }
  }

  /**
   * Generate a new UUID v4 for SyncKey
   */
  _generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  /**
   * Get or create SyncKey from localStorage
   * Returns existing key or generates new one
   */
  getSyncKey() {
    let syncKey = localStorage.getItem('becomeyou_synckey');
    if (!syncKey) {
      syncKey = this._generateUUID();
      localStorage.setItem('becomeyou_synckey', syncKey);
      console.log('[SYNC] Generated new SyncKey:', syncKey);
    }
    return syncKey;
  }

  /**
   * Set a custom SyncKey (user-provided)
   * Validates format (should be UUID v4)
   */
  setSyncKey(syncKey) {
    if (!this._isValidSyncKey(syncKey)) {
      console.error('[SYNC] Invalid SyncKey format');
      return false;
    }
    localStorage.setItem('becomeyou_synckey', syncKey);
    console.log('[SYNC] SyncKey updated:', syncKey);
    return true;
  }

  /**
   * Validate SyncKey format (UUID v4)
   */
  _isValidSyncKey(syncKey) {
    // UUID v4 regex pattern
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return typeof syncKey === 'string' && uuidPattern.test(syncKey);
  }

  /**
   * Regenerate SyncKey (e.g., for new device or reset)
   */
  regenerateSyncKey() {
    const newSyncKey = this._generateUUID();
    localStorage.setItem('becomeyou_synckey', newSyncKey);
    console.log('[SYNC] SyncKey regenerated:', newSyncKey);
    return newSyncKey;
  }

  /**
   * Clear SyncKey from storage (used for logout/reset)
   */
  clearSyncKey() {
    localStorage.removeItem('becomeyou_synckey');
    console.log('[SYNC] SyncKey cleared');
  }
}

// Initialize global instance
const syncManager = new SyncManager();
