/**
 * Unit tests for validation.js (Cloudflare Workers)
 * Tests server-side data validation
 */

import { validateData, validateSyncRequest, extractAndValidateSyncKey } from '../src/validation.js';

describe('Validation Module', () => {
  describe('extractAndValidateSyncKey', () => {
    it('should extract valid UUID from Bearer token', () => {
      const syncKey = '550e8400-e29b-41d4-a716-446655440000';
      const authHeader = `Bearer ${syncKey}`;

      const result = extractAndValidateSyncKey(authHeader);

      expect(result.valid).toBe(true);
      expect(result.syncKey).toBe(syncKey);
    });

    it('should reject missing Authorization header', () => {
      const result = extractAndValidateSyncKey(null);

      expect(result.valid).toBe(false);
      expect(result.error).toContain('Missing');
    });

    it('should reject invalid Authorization header format', () => {
      const result = extractAndValidateSyncKey('InvalidFormat');

      expect(result.valid).toBe(false);
      expect(result.error).toContain('format');
    });

    it('should reject invalid UUID format', () => {
      const result = extractAndValidateSyncKey('Bearer not-a-uuid');

      expect(result.valid).toBe(false);
      expect(result.error).toContain('syncKey');
    });

    it('should be case-insensitive for Bearer prefix', () => {
      const syncKey = '550e8400-e29b-41d4-a716-446655440000';
      const result = extractAndValidateSyncKey(`bearer ${syncKey}`);

      expect(result.valid).toBe(true);
      expect(result.syncKey).toBe(syncKey);
    });
  });

  describe('validateData', () => {
    const validData = {
      syncKey: '550e8400-e29b-41d4-a716-446655440000',
      version: '1.0.0',
      lastModified: new Date().toISOString(),
      categories: [
        {
          name: 'Physical',
          foci: [
            {
              id: 'focus-1',
              name: 'Exercise',
              temperature: 65,
              state: 'warm',
              weight: 50,
              history: [50, 60, 65],
              lastUpdated: new Date().toISOString()
            }
          ],
          temperature: 65,
          lastUpdated: new Date().toISOString()
        },
        {
          name: 'Mental',
          foci: [
            {
              id: 'focus-2',
              name: 'Reading',
              temperature: 45,
              state: 'warm',
              weight: 50,
              history: [45],
              lastUpdated: new Date().toISOString()
            }
          ],
          temperature: 45,
          lastUpdated: new Date().toISOString()
        },
        { name: 'Creative', foci: [], temperature: 0, lastUpdated: new Date().toISOString() },
        { name: 'Professional', foci: [], temperature: 0, lastUpdated: new Date().toISOString() },
        { name: 'Social', foci: [], temperature: 0, lastUpdated: new Date().toISOString() },
        { name: 'Emotional', foci: [], temperature: 0, lastUpdated: new Date().toISOString() },
        { name: 'Philosophical', foci: [], temperature: 0, lastUpdated: new Date().toISOString() }
      ],
      checkins: [
        {
          id: 'checkin-1',
          categoryId: 'Physical',
          focusId: 'focus-1',
          strength: 'medium',
          points: 10,
          note: 'Great workout',
          timestamp: new Date().toISOString()
        }
      ],
      onboardingComplete: true
    };

    it('should validate correct data structure', () => {
      const result = validateData(validData);

      expect(result).toBe(true);
    });

    it('should reject invalid syncKey', () => {
      const data = { ...validData, syncKey: 'invalid-uuid' };

      const result = validateData(data);

      expect(result).toBe(false);
    });

    it('should reject missing lastModified', () => {
      const data = { ...validData, lastModified: undefined };

      const result = validateData(data);

      expect(result).toBe(false);
    });

    it('should reject invalid lastModified timestamp', () => {
      const data = { ...validData, lastModified: 'not-a-date' };

      const result = validateData(data);

      expect(result).toBe(false);
    });

    it('should reject incorrect number of categories', () => {
      const data = { ...validData, categories: validData.categories.slice(0, 5) };

      const result = validateData(data);

      expect(result).toBe(false);
    });

    it('should reject invalid category name', () => {
      const data = {
        ...validData,
        categories: [
          {
            ...validData.categories[0],
            name: 'InvalidCategory'
          },
          ...validData.categories.slice(1)
        ]
      };

      const result = validateData(data);

      expect(result).toBe(false);
    });

    it('should reject focus with invalid state', () => {
      const data = {
        ...validData,
        categories: [
          {
            ...validData.categories[0],
            foci: [
              {
                ...validData.categories[0].foci[0],
                state: 'invalid'
              }
            ]
          },
          ...validData.categories.slice(1)
        ]
      };

      const result = validateData(data);

      expect(result).toBe(false);
    });

    it('should reject focus with temperature out of range', () => {
      const data = {
        ...validData,
        categories: [
          {
            ...validData.categories[0],
            foci: [
              {
                ...validData.categories[0].foci[0],
                temperature: 150
              }
            ]
          },
          ...validData.categories.slice(1)
        ]
      };

      const result = validateData(data);

      expect(result).toBe(false);
    });

    it('should reject checkin with invalid strength', () => {
      const data = {
        ...validData,
        checkins: [
          {
            ...validData.checkins[0],
            strength: 'invalid'
          }
        ]
      };

      const result = validateData(data);

      expect(result).toBe(false);
    });

    it('should reject checkin with invalid timestamp', () => {
      const data = {
        ...validData,
        checkins: [
          {
            ...validData.checkins[0],
            timestamp: 'not-a-date'
          }
        ]
      };

      const result = validateData(data);

      expect(result).toBe(false);
    });

    it('should reject non-object data', () => {
      expect(validateData(null)).toBe(false);
      expect(validateData('string')).toBe(false);
      expect(validateData(123)).toBe(false);
    });
  });

  describe('validateSyncRequest', () => {
    const validBody = {
      data: {
        syncKey: '550e8400-e29b-41d4-a716-446655440000',
        version: '1.0.0',
        lastModified: new Date().toISOString(),
        categories: [
          {
            name: 'Physical',
            foci: [{
              id: 'f1',
              name: 'Exercise',
              temperature: 50,
              state: 'warm',
              weight: 50,
              history: [50],
              lastUpdated: new Date().toISOString()
            }],
            temperature: 50,
            lastUpdated: new Date().toISOString()
          },
          { name: 'Mental', foci: [], temperature: 0, lastUpdated: new Date().toISOString() },
          { name: 'Creative', foci: [], temperature: 0, lastUpdated: new Date().toISOString() },
          { name: 'Professional', foci: [], temperature: 0, lastUpdated: new Date().toISOString() },
          { name: 'Social', foci: [], temperature: 0, lastUpdated: new Date().toISOString() },
          { name: 'Emotional', foci: [], temperature: 0, lastUpdated: new Date().toISOString() },
          { name: 'Philosophical', foci: [], temperature: 0, lastUpdated: new Date().toISOString() }
        ],
        checkins: [],
        onboardingComplete: true
      },
      lastModified: new Date().toISOString(),
      clientVersion: 1234567890
    };

    it('should validate correct sync request', () => {
      const result = validateSyncRequest(validBody);

      expect(result.valid).toBe(true);
    });

    it('should reject missing data field', () => {
      const body = { lastModified: new Date().toISOString(), clientVersion: 123 };

      const result = validateSyncRequest(body);

      expect(result.valid).toBe(false);
      expect(result.error).toContain('data');
    });

    it('should reject invalid data schema', () => {
      const body = {
        ...validBody,
        data: { ...validBody.data, syncKey: 'invalid' }
      };

      const result = validateSyncRequest(body);

      expect(result.valid).toBe(false);
      expect(result.error).toContain('schema');
    });

    it('should reject missing lastModified', () => {
      const body = { data: validBody.data, clientVersion: 123 };

      const result = validateSyncRequest(body);

      expect(result.valid).toBe(false);
      expect(result.error).toContain('lastModified');
    });

    it('should reject invalid lastModified timestamp', () => {
      const body = {
        ...validBody,
        lastModified: 'not-a-date'
      };

      const result = validateSyncRequest(body);

      expect(result.valid).toBe(false);
      expect(result.error).toContain('lastModified');
    });

    it('should reject missing clientVersion', () => {
      const body = { data: validBody.data, lastModified: new Date().toISOString() };

      const result = validateSyncRequest(body);

      expect(result.valid).toBe(false);
      expect(result.error).toContain('clientVersion');
    });

    it('should reject invalid clientVersion type', () => {
      const body = {
        ...validBody,
        clientVersion: 'not-a-number'
      };

      const result = validateSyncRequest(body);

      expect(result.valid).toBe(false);
      expect(result.error).toContain('clientVersion');
    });

    it('should reject null body', () => {
      const result = validateSyncRequest(null);

      expect(result.valid).toBe(false);
    });
  });
});
