/**
 * DataManager - LocalStorage interface for BecomeYou
 * Handles all data persistence, validation, and schema management
 */

class DataManager {
  constructor() {
    this.STORAGE_KEY = 'becomeyou_data';
    this.SCHEMA_VERSION = '1.0.0';
    this.data = null;
  }

  /**
   * Initialize data on page load
   * If data exists in localStorage, load it; otherwise create new structure
   * @returns {object} User data object
   */
  init() {
    const existing = this.loadData();
    if (existing) {
      this.data = existing;
      return this.data;
    }

    // Create new user data
    this.data = this._createInitialData();
    this.saveData(this.data);
    return this.data;
  }

  /**
   * Create initial data structure with default categories
   * @private
   * @returns {object} New data structure
   */
  _createInitialData() {
    return {
      syncKey: this.generateSyncKey(),
      version: this.SCHEMA_VERSION,
      createdAt: new Date().toISOString(),
      lastModified: new Date().toISOString(),
      categories: this._getDefaultCategories(),
      checkins: []
    };
  }

  /**
   * Get default 7 life categories
   * @private
   * @returns {array} Array of category objects (without foci yet)
   */
  _getDefaultCategories() {
    const defaults = [
      {
        id: 'physical',
        name: 'Physical',
        description: 'Health, fitness, body maintenance, rest, and energy'
      },
      {
        id: 'mental',
        name: 'Mental',
        description: 'Learning, focus, intellectual growth, problem-solving'
      },
      {
        id: 'creative',
        name: 'Creative',
        description: 'Making things, artistic expression, craft, innovation'
      },
      {
        id: 'professional',
        name: 'Professional',
        description: 'Career, skill-building, impact, leadership'
      },
      {
        id: 'social',
        name: 'Social',
        description: 'Relationships, connection, community, presence'
      },
      {
        id: 'emotional',
        name: 'Emotional',
        description: 'Self-awareness, emotional regulation, resilience'
      },
      {
        id: 'philosophical',
        name: 'Philosophical',
        description: 'Meaning-making, values alignment, reflection, purpose'
      }
    ];

    return defaults.map(cat => ({
      ...cat,
      foci: [],
      temperature: 50,
      lastUpdated: new Date().toISOString()
    }));
  }

  /**
   * Load data from localStorage
   * @returns {object|null} Parsed data or null if not found/invalid
   */
  loadData() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (!raw) return null;

      const data = JSON.parse(raw);
      if (this._validateSchema(data)) {
        return data;
      }
      return null;
    } catch (error) {
      console.error('Error loading data from localStorage:', error);
      return null;
    }
  }

  /**
   * Save data to localStorage
   * @param {object} data - Data to persist
   * @returns {boolean} Success status
   */
  saveData(data) {
    try {
      if (!this._validateSchema(data)) {
        console.error('Data validation failed, not saving');
        return false;
      }

      data.lastModified = new Date().toISOString();
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
      this.data = data;
      return true;
    } catch (error) {
      console.error('Error saving data to localStorage:', error);
      return false;
    }
  }

  /**
   * Validate data against schema
   * @private
   * @param {object} data - Data to validate
   * @returns {boolean} Validation result
   */
  _validateSchema(data) {
    if (!data || typeof data !== 'object') return false;

    // Check required root fields
    if (!data.syncKey || !data.version || !data.createdAt || !data.lastModified) {
      return false;
    }

    if (!Array.isArray(data.categories) || data.categories.length !== 7) {
      return false;
    }

    if (!Array.isArray(data.checkins)) {
      return false;
    }

    // Validate categories and foci
    for (const category of data.categories) {
      if (!category.id || !category.name || !Array.isArray(category.foci)) {
        return false;
      }

      if (category.foci.length < 1 || category.foci.length > 5) {
        return false;
      }

      // Validate weight sum (allow ±0.01 for floating-point precision)
      const weightSum = category.foci.reduce((sum, focus) => sum + focus.weight, 0);
      if (Math.abs(weightSum - 1.0) > 0.01) {
        return false;
      }

      // Validate each focus
      for (const focus of category.foci) {
        if (!focus.id || !focus.name || focus.weight < 0 || focus.weight > 1) {
          return false;
        }
        if (typeof focus.temperature !== 'number' || focus.temperature < 0 || focus.temperature > 100) {
          return false;
        }
        if (focus.state !== 'normal' && focus.state !== 'cold') {
          return false;
        }
      }
    }

    // Validate check-ins
    for (const checkin of data.checkins) {
      if (!checkin.id || !checkin.timestamp || !checkin.focusId || !checkin.categoryId) {
        return false;
      }
      if (!['small', 'medium', 'strong'].includes(checkin.demonstration)) {
        return false;
      }
      if (typeof checkin.points !== 'number' || checkin.points < 0) {
        return false;
      }
    }

    return true;
  }

  /**
   * Generate UUID v4
   * @returns {string} UUID v4 string
   */
  generateSyncKey() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * Set up initial user data with foci during onboarding
   * @param {array} categoriesWithFoci - Categories with foci and weights defined
   * @returns {boolean} Success status
   */
  initializeUserData(categoriesWithFoci) {
    if (!this.data) {
      console.error('Data not initialized');
      return false;
    }

    // Update categories with foci
    this.data.categories = categoriesWithFoci;

    // Calculate initial category temperatures
    for (const category of this.data.categories) {
      category.temperature = this._calculateCategoryTemperature(category.foci);
      category.lastUpdated = new Date().toISOString();
    }

    this.data.lastModified = new Date().toISOString();
    return this.saveData(this.data);
  }

  /**
   * Get all categories
   * @returns {array} Array of category objects
   */
  getCategories() {
    if (!this.data) return [];
    return this.data.categories;
  }

  /**
   * Get a specific category by ID
   * @param {string} categoryId - Category ID
   * @returns {object|null} Category object or null if not found
   */
  getCategory(categoryId) {
    if (!this.data) return null;
    return this.data.categories.find(cat => cat.id === categoryId) || null;
  }

  /**
   * Get a specific focus by ID
   * @param {string} categoryId - Category ID
   * @param {string} focusId - Focus ID
   * @returns {object|null} Focus object or null if not found
   */
  getFocus(categoryId, focusId) {
    const category = this.getCategory(categoryId);
    if (!category) return null;
    return category.foci.find(f => f.id === focusId) || null;
  }

  /**
   * Get all check-ins
   * @returns {array} Array of check-in objects
   */
  getCheckins() {
    if (!this.data) return [];
    return this.data.checkins;
  }

  /**
   * Get check-ins for a specific focus
   * @param {string} focusId - Focus ID to filter by
   * @returns {array} Array of matching check-in objects
   */
  getCheckinsForFocus(focusId) {
    if (!this.data) return [];
    return this.data.checkins.filter(c => c.focusId === focusId);
  }

  /**
   * Get check-ins for a specific date (ISO date string, e.g., "2025-03-30")
   * @param {string} dateString - ISO date string (YYYY-MM-DD)
   * @returns {array} Array of check-ins for that date
   */
  getCheckinsForDate(dateString) {
    if (!this.data) return [];
    return this.data.checkins.filter(c => {
      const checkinDate = c.timestamp.split('T')[0];
      return checkinDate === dateString;
    });
  }

  /**
   * Add a check-in record and update focus/category temperatures
   * @param {string} categoryId - Category ID
   * @param {string} focusId - Focus ID
   * @param {string} demonstration - 'small' | 'medium' | 'strong'
   * @param {number} points - Points awarded (should be pre-calculated by temperature engine)
   * @param {string} note - Optional user note
   * @returns {boolean} Success status
   */
  addCheckIn(categoryId, focusId, demonstration, points, note = '') {
    if (!this.data) return false;

    const focus = this.getFocus(categoryId, focusId);
    if (!focus) {
      console.error(`Focus ${focusId} not found in category ${categoryId}`);
      return false;
    }

    // Create check-in record
    const checkin = {
      id: this.generateSyncKey(),
      timestamp: new Date().toISOString(),
      focusId: focusId,
      categoryId: categoryId,
      demonstration: demonstration,
      points: points,
      note: note
    };

    // Update focus temperature
    focus.temperature = Math.min(100, Math.max(0, focus.temperature + points));
    focus.lastUpdated = new Date().toISOString();

    // Update focus state (normal/cold)
    if (focus.temperature < 30) {
      if (focus.state === 'normal') {
        focus.state = 'cold';
        focus.coldSince = new Date().toISOString();
      }
    } else {
      if (focus.state === 'cold') {
        focus.state = 'normal';
        focus.coldSince = null;
      }
    }

    // Recalculate category temperature
    const category = this.getCategory(categoryId);
    if (category) {
      category.temperature = this._calculateCategoryTemperature(category.foci);
      category.lastUpdated = new Date().toISOString();
    }

    // Add check-in to history
    this.data.checkins.push(checkin);
    this.data.lastModified = new Date().toISOString();

    return this.saveData(this.data);
  }

  /**
   * Apply decay to all foci based on time since last update
   * Should be called on page load
   * @returns {boolean} Success status
   */
  applyDecayToAllFoci() {
    if (!this.data) return false;

    const now = new Date();

    for (const category of this.data.categories) {
      let categoryUpdated = false;

      for (const focus of category.foci) {
        const lastUpdated = new Date(focus.lastUpdated);
        const daysSinceUpdate = Math.floor((now - lastUpdated) / (1000 * 60 * 60 * 24));

        if (daysSinceUpdate > 0) {
          const isCold = focus.state === 'cold';
          const decayPerDay = isCold ? 8 : 10;
          const totalDecay = decayPerDay * daysSinceUpdate;

          focus.temperature = Math.max(0, focus.temperature - totalDecay);
          focus.lastUpdated = now.toISOString();
          categoryUpdated = true;

          // Update state if needed
          if (focus.temperature < 30) {
            if (focus.state === 'normal') {
              focus.state = 'cold';
              focus.coldSince = now.toISOString();
            }
          } else {
            if (focus.state === 'cold') {
              focus.state = 'normal';
              focus.coldSince = null;
            }
          }
        }
      }

      if (categoryUpdated) {
        category.temperature = this._calculateCategoryTemperature(category.foci);
        category.lastUpdated = now.toISOString();
      }
    }

    this.data.lastModified = now.toISOString();
    return this.saveData(this.data);
  }

  /**
   * Calculate category temperature as weighted average of foci
   * @private
   * @param {array} foci - Array of focus objects with temperature and weight
   * @returns {number} Weighted average temperature (0-100)
   */
  _calculateCategoryTemperature(foci) {
    if (!foci || foci.length === 0) return 50;

    const weightedSum = foci.reduce((sum, focus) => {
      return sum + (focus.temperature * focus.weight);
    }, 0);

    return Math.round(weightedSum);
  }

  /**
   * Clear all data (factory reset)
   * @returns {boolean} Success status
   */
  clearAllData() {
    try {
      localStorage.removeItem(this.STORAGE_KEY);
      this.data = null;
      return true;
    } catch (error) {
      console.error('Error clearing data:', error);
      return false;
    }
  }

  /**
   * Export data as JSON string (for backup)
   * @returns {string} JSON string of current data
   */
  exportData() {
    if (!this.data) return null;
    return JSON.stringify(this.data, null, 2);
  }

  /**
   * Import data from JSON string
   * @param {string} jsonString - JSON string to import
   * @returns {boolean} Success status
   */
  importData(jsonString) {
    try {
      const data = JSON.parse(jsonString);
      if (this._validateSchema(data)) {
        return this.saveData(data);
      }
      return false;
    } catch (error) {
      console.error('Error importing data:', error);
      return false;
    }
  }

  /**
   * Get data version for sync purposes
   * Uses lastModified timestamp as version number
   * @returns {number} Version number (milliseconds since epoch)
   */
  getDataVersion() {
    if (!this.data || !this.data.lastModified) return 0;
    return new Date(this.data.lastModified).getTime();
  }

  /**
   * Merge external data into local state
   * Called by SyncManager when conflict resolution produces merged data
   * @param {object} mergedData - Data resulting from conflict resolution
   * @returns {boolean} Success status
   */
  mergeData(mergedData) {
    if (!this._validateSchema(mergedData)) {
      console.error('Merged data fails schema validation');
      return false;
    }
    return this.saveData(mergedData);
  }
}

// Initialize global instance
const dataManager = new DataManager();
