/**
 * Unit tests for SyncManager (sync.js)
 * Tests push, pull, conflict resolution, and cross-tab synchronization
 */

describe('SyncManager', () => {
  let manager;
  let mockFetch;

  beforeEach(() => {
    // Create a new SyncManager instance for each test
    manager = new SyncManager();

    // Mock fetch
    mockFetch = jest.fn();
    global.fetch = mockFetch;

    // Mock localStorage
    const localStorageMock = {
      getItem: jest.fn(),
      setItem: jest.fn(),
      removeItem: jest.fn(),
      clear: jest.fn()
    };
    global.localStorage = localStorageMock;

    // Mock dispatchEvent
    global.dispatchEvent = jest.fn();

    // Clear all timers
    jest.clearAllTimers();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('_makeRequest', () => {
    it('should include Bearer token in Authorization header', async () => {
      mockFetch.mockResolvedValueOnce({
        status: 200,
        json: async () => ({ success: true })
      });

      const syncKey = '550e8400-e29b-41d4-a716-446655440000';
      await manager._makeRequest('GET', syncKey);

      expect(mockFetch).toHaveBeenCalledWith(
        manager.CLOUDFLARE_ENDPOINT,
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: `Bearer ${syncKey}`
          })
        })
      );
    });

    it('should timeout after REQUEST_TIMEOUT milliseconds', async () => {
      jest.useFakeTimers();

      mockFetch.mockImplementationOnce(() => {
        return new Promise(() => {}); // Never resolves
      });

      const syncKey = '550e8400-e29b-41d4-a716-446655440000';
      const promise = manager._makeRequest('GET', syncKey);

      jest.advanceTimersByTime(manager.REQUEST_TIMEOUT + 1);

      await expect(promise).rejects.toThrow();

      jest.useRealTimers();
    });

    it('should handle network errors gracefully', async () => {
      mockFetch.mockRejectedValueOnce(new TypeError('Network error'));

      const syncKey = '550e8400-e29b-41d4-a716-446655440000';

      await expect(manager._makeRequest('GET', syncKey))
        .rejects.toThrow(TypeError);
    });

    it('should include request body for POST requests', async () => {
      mockFetch.mockResolvedValueOnce({
        status: 200,
        json: async () => ({ success: true })
      });

      const syncKey = '550e8400-e29b-41d4-a716-446655440000';
      const body = { data: { test: 'value' }, lastModified: new Date().toISOString() };

      await manager._makeRequest('POST', syncKey, body);

      expect(mockFetch).toHaveBeenCalledWith(
        manager.CLOUDFLARE_ENDPOINT,
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify(body)
        })
      );
    });
  });

  describe('pushToCloud', () => {
    it('should return false if sync not enabled', async () => {
      manager.syncEnabled = false;
      const data = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date().toISOString() };

      const result = await manager.pushToCloud('550e8400-e29b-41d4-a716-446655440000', data);

      expect(result).toBe(false);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should skip push if data checksum unchanged', async () => {
      manager.syncEnabled = true;
      const data = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date().toISOString() };

      // Set last checksum
      manager.lastPushChecksum = manager._calculateChecksum(data);

      mockFetch.mockResolvedValueOnce({
        status: 200,
        json: async () => ({ success: true })
      });

      const result = await manager.pushToCloud('550e8400-e29b-41d4-a716-446655440000', data);

      expect(result).toBe(true);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should update lastSyncTime on successful push', async () => {
      manager.syncEnabled = true;
      const data = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date().toISOString() };

      mockFetch.mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ success: true })
      });

      const beforeTime = Date.now();
      await manager.pushToCloud('550e8400-e29b-41d4-a716-446655440000', data);
      const afterTime = Date.now();

      expect(manager.lastSyncTime).toBeGreaterThanOrEqual(beforeTime);
      expect(manager.lastSyncTime).toBeLessThanOrEqual(afterTime);
    });

    it('should emit sync-complete event on success', async () => {
      manager.syncEnabled = true;
      const data = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date().toISOString() };

      mockFetch.mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ success: true })
      });

      await manager.pushToCloud('550e8400-e29b-41d4-a716-446655440000', data);

      expect(global.dispatchEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'sync-complete'
        })
      );
    });

    it('should return false on 401 unauthorized', async () => {
      manager.syncEnabled = true;
      const data = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date().toISOString() };

      mockFetch.mockResolvedValueOnce({
        status: 401,
        ok: false,
        json: async () => ({ error: 'Unauthorized' })
      });

      const result = await manager.pushToCloud('550e8400-e29b-41d4-a716-446655440000', data);

      expect(result).toBe(false);
    });

    it('should emit sync-conflict event on 409', async () => {
      manager.syncEnabled = true;
      const data = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date().toISOString() };
      const remoteData = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date(Date.now() + 1000).toISOString() };

      mockFetch.mockResolvedValueOnce({
        status: 409,
        ok: false,
        json: async () => ({ error: 'Conflict', data: remoteData })
      });

      await manager.pushToCloud('550e8400-e29b-41d4-a716-446655440000', data);

      expect(global.dispatchEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'sync-conflict'
        })
      );
    });
  });

  describe('pullFromCloud', () => {
    it('should return null if sync not enabled', async () => {
      manager.syncEnabled = false;
      const data = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date().toISOString() };

      const result = await manager.pullFromCloud('550e8400-e29b-41d4-a716-446655440000', data);

      expect(result).toBeNull();
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should return null on 404 (first sync, no cloud data)', async () => {
      manager.syncEnabled = true;
      const data = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date().toISOString() };

      mockFetch.mockResolvedValueOnce({
        status: 404,
        ok: false,
        json: async () => ({ error: 'Not found' })
      });

      const result = await manager.pullFromCloud('550e8400-e29b-41d4-a716-446655440000', data);

      expect(result).toBeNull();
    });

    it('should compare timestamps and skip download if local is current', async () => {
      manager.syncEnabled = true;
      const now = new Date().toISOString();
      const localData = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: now };
      const remoteData = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date(Date.now() - 5000).toISOString() };

      mockFetch.mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ success: true, data: remoteData })
      });

      const result = await manager.pullFromCloud('550e8400-e29b-41d4-a716-446655440000', localData);

      expect(result).toBeNull(); // Local is newer, no download needed
    });

    it('should return remote data if newer than local', async () => {
      manager.syncEnabled = true;
      const localData = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date().toISOString() };
      const remoteData = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date(Date.now() + 5000).toISOString() };

      mockFetch.mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ success: true, data: remoteData })
      });

      const result = await manager.pullFromCloud('550e8400-e29b-41d4-a716-446655440000', localData);

      expect(result).toEqual(remoteData);
    });

    it('should update lastSyncTime on successful pull', async () => {
      manager.syncEnabled = true;
      const localData = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date().toISOString() };
      const remoteData = { syncKey: '550e8400-e29b-41d4-a716-446655440000', lastModified: new Date(Date.now() + 5000).toISOString() };

      mockFetch.mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ success: true, data: remoteData })
      });

      const beforeTime = Date.now();
      await manager.pullFromCloud('550e8400-e29b-41d4-a716-446655440000', localData);
      const afterTime = Date.now();

      expect(manager.lastSyncTime).toBeGreaterThanOrEqual(beforeTime);
      expect(manager.lastSyncTime).toBeLessThanOrEqual(afterTime);
    });
  });

  describe('resolveConflict', () => {
    it('should prefer remote if remote is newer', async () => {
      const localData = {
        syncKey: '550e8400-e29b-41d4-a716-446655440000',
        lastModified: new Date().toISOString(),
        categories: []
      };
      const remoteData = {
        syncKey: '550e8400-e29b-41d4-a716-446655440000',
        lastModified: new Date(Date.now() + 10000).toISOString(),
        categories: [{ name: 'Remote' }]
      };

      const result = await manager.resolveConflict(localData, remoteData);

      expect(result.categories).toEqual(remoteData.categories);
    });

    it('should prefer local if local is newer', async () => {
      const localData = {
        syncKey: '550e8400-e29b-41d4-a716-446655440000',
        lastModified: new Date(Date.now() + 10000).toISOString(),
        categories: [{ name: 'Local' }]
      };
      const remoteData = {
        syncKey: '550e8400-e29b-41d4-a716-446655440000',
        lastModified: new Date().toISOString(),
        categories: []
      };

      const result = await manager.resolveConflict(localData, remoteData);

      expect(result.categories).toEqual(localData.categories);
    });
  });

  describe('_intelligentMerge', () => {
    it('should merge check-ins without duplicates', () => {
      const checkin1 = { id: '1', timestamp: new Date().toISOString() };
      const checkin2 = { id: '2', timestamp: new Date(Date.now() + 1000).toISOString() };
      const checkin3 = { id: '3', timestamp: new Date(Date.now() + 2000).toISOString() };

      const localData = {
        categories: [],
        checkins: [checkin1, checkin2]
      };
      const remoteData = {
        categories: [],
        checkins: [checkin2, checkin3]
      };

      const result = manager._mergeCheckins(localData.checkins, remoteData.checkins);

      expect(result.length).toBe(3);
      expect(result.map(c => c.id)).toEqual(['1', '2', '3']);
    });

    it('should sort merged check-ins by timestamp', () => {
      const checkin1 = { id: '1', timestamp: new Date(1000).toISOString() };
      const checkin2 = { id: '2', timestamp: new Date(3000).toISOString() };
      const checkin3 = { id: '3', timestamp: new Date(2000).toISOString() };

      const localData = { checkins: [checkin1, checkin2] };
      const remoteData = { checkins: [checkin3] };

      const result = manager._mergeCheckins(localData.checkins, remoteData.checkins);

      expect(result.map(c => c.id)).toEqual(['1', '3', '2']);
    });
  });

  describe('enableSync / disableSync', () => {
    it('should enable sync and set up periodic syncing', () => {
      jest.useFakeTimers();

      manager.enableSync();

      expect(manager.syncEnabled).toBe(true);
      expect(manager.syncInterval).toBeDefined();
      expect(global.dispatchEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'sync-enabled'
        })
      );

      jest.useRealTimers();
    });

    it('should disable sync and clear timers', () => {
      jest.useFakeTimers();

      manager.enableSync();
      manager.disableSync();

      expect(manager.syncEnabled).toBe(false);
      expect(manager.syncInterval).toBeNull();
      expect(global.dispatchEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'sync-disabled'
        })
      );

      jest.useRealTimers();
    });
  });

  describe('debouncedPush', () => {
    it('should debounce rapid push calls', () => {
      jest.useFakeTimers();

      const syncKey = '550e8400-e29b-41d4-a716-446655440000';
      const data = { syncKey, lastModified: new Date().toISOString() };

      manager.syncEnabled = true;
      mockFetch.mockResolvedValue({
        status: 200,
        ok: true,
        json: async () => ({ success: true })
      });

      // Call debounce 5 times rapidly
      for (let i = 0; i < 5; i++) {
        manager.debouncedPush(syncKey, data);
      }

      // Should not have called fetch yet
      expect(mockFetch).not.toHaveBeenCalled();

      // Advance past debounce delay
      jest.advanceTimersByTime(manager.DEBOUNCE_DELAY + 100);

      // Should only call fetch once, not 5 times
      expect(mockFetch).toHaveBeenCalledTimes(1);

      jest.useRealTimers();
    });
  });

  describe('_calculateChecksum', () => {
    it('should return different checksums for different data', () => {
      const data1 = { test: 'value1' };
      const data2 = { test: 'value2' };

      const checksum1 = manager._calculateChecksum(data1);
      const checksum2 = manager._calculateChecksum(data2);

      expect(checksum1).not.toBe(checksum2);
    });

    it('should return same checksum for identical data', () => {
      const data1 = { test: 'value' };
      const data2 = { test: 'value' };

      const checksum1 = manager._calculateChecksum(data1);
      const checksum2 = manager._calculateChecksum(data2);

      expect(checksum1).toBe(checksum2);
    });
  });

  describe('setupStorageListeners', () => {
    it('should listen for storage events', () => {
      const addEventListenerSpy = jest.spyOn(window, 'addEventListener');

      manager.setupStorageListeners();

      expect(addEventListenerSpy).toHaveBeenCalledWith('storage', expect.any(Function));
    });

    it('should listen for visibility changes', () => {
      const addEventListenerSpy = jest.spyOn(document, 'addEventListener');

      manager.setupStorageListeners();

      expect(addEventListenerSpy).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
    });
  });
});
