/**
 * TemperatureEngine - Pure calculation functions for temperature dynamics
 * All functions are deterministic: same input → same output, no side effects
 */

class TemperatureEngine {
  constructor() {
    // Temperature system constants
    this.INITIAL_TEMP = 50;
    this.MIN_TEMP = 0;
    this.MAX_TEMP = 100;
    this.COLD_THRESHOLD = 30;
    this.NORMAL_DECAY_PER_DAY = 10;
    this.COLD_DECAY_PER_DAY = 8;
    this.COLD_STATE_POINT_CAP = 10;

    // Point ranges by demonstration strength
    this.POINTS = {
      small: { min: 3, max: 6 },
      medium: { min: 8, max: 12 },
      strong: { min: 15, max: 20 }
    };
  }

  /**
   * Calculate decay for a focus based on days since last update
   * @param {number} currentTemp - Current temperature (0-100)
   * @param {string} lastUpdatedISO - ISO-8601 timestamp of last update
   * @param {boolean} isCold - Whether focus is currently in cold state
   * @returns {number} Temperature after applying decay
   */
  calculateDecay(currentTemp, lastUpdatedISO, isCold = false) {
    const lastUpdated = new Date(lastUpdatedISO);
    const now = new Date();
    const daysSinceUpdate = Math.floor((now - lastUpdated) / (1000 * 60 * 60 * 24));

    if (daysSinceUpdate <= 0) {
      return this._clampTemp(currentTemp);
    }

    const decayPerDay = isCold ? this.COLD_DECAY_PER_DAY : this.NORMAL_DECAY_PER_DAY;
    const totalDecay = decayPerDay * daysSinceUpdate;
    const newTemp = currentTemp - totalDecay;

    return this._clampTemp(newTemp);
  }

  /**
   * Apply check-in points to temperature
   * Respects cold state point caps
   * @param {number} currentTemp - Current temperature
   * @param {string} demonstration - 'small' | 'medium' | 'strong'
   * @param {boolean} isCold - Whether focus is in cold state
   * @param {number} pointsToAward - Pre-calculated points (used by system)
   * @returns {object} { newTemp, points: actual points awarded }
   */
  applyCheckIn(currentTemp, demonstration, isCold = false, pointsToAward = null) {
    let points;

    // Use provided points or calculate randomly within range
    if (pointsToAward !== null) {
      points = pointsToAward;
    } else {
      const range = this.POINTS[demonstration] || this.POINTS.small;
      points = this._randomInRange(range.min, range.max);
    }

    // Apply cold state point cap
    if (isCold) {
      points = Math.min(points, this.COLD_STATE_POINT_CAP);
    }

    const newTemp = currentTemp + points;
    return {
      newTemp: this._clampTemp(newTemp),
      points: points
    };
  }

  /**
   * Determine focus state based on temperature
   * @param {number} temp - Temperature (0-100)
   * @returns {string} 'normal' or 'cold'
   */
  determineState(temp) {
    return temp < this.COLD_THRESHOLD ? 'cold' : 'normal';
  }

  /**
   * Check if state transition should occur
   * @param {string} currentState - Current state ('normal' | 'cold')
   * @param {number} temp - New temperature
   * @returns {object} { shouldTransition, newState, coldSince }
   */
  checkStateTransition(currentState, temp) {
    const newState = this.determineState(temp);

    if (currentState === newState) {
      return { shouldTransition: false, newState: newState, coldSince: null };
    }

    return {
      shouldTransition: true,
      newState: newState,
      coldSince: newState === 'cold' ? new Date().toISOString() : null
    };
  }

  /**
   * Calculate category temperature as weighted average of foci
   * @param {array} foci - Array of focus objects with { temperature, weight }
   * @returns {number} Weighted average temperature (0-100), rounded to integer
   */
  calculateCategoryTemp(foci) {
    if (!foci || foci.length === 0) {
      return this.INITIAL_TEMP;
    }

    const weightedSum = foci.reduce((sum, focus) => {
      return sum + (focus.temperature * focus.weight);
    }, 0);

    return Math.round(weightedSum);
  }

  /**
   * Calculate suggested points for a demonstration
   * Returns a range or specific value
   * @param {string} demonstration - 'small' | 'medium' | 'strong'
   * @param {boolean} isCold - Whether in cold state
   * @returns {object} { min, max, suggested: (random within range) }
   */
  suggestPoints(demonstration, isCold = false) {
    let range = this.POINTS[demonstration] || this.POINTS.small;

    if (isCold) {
      range = {
        min: Math.min(range.min, this.COLD_STATE_POINT_CAP),
        max: Math.min(range.max, this.COLD_STATE_POINT_CAP)
      };
    }

    return {
      min: range.min,
      max: range.max,
      suggested: this._randomInRange(range.min, range.max)
    };
  }

  /**
   * Get temperature color information for visualization
   * Maps temperature to color properties
   * @param {number} temp - Temperature (0-100)
   * @param {string} state - State ('normal' or 'cold')
   * @returns {object} { hue, saturation, lightness, hexColor }
   */
  getTemperatureColor(temp, state = 'normal') {
    // Map temperature to hue (cold=blue 240°, warm=red 0°)
    const hue = 240 - (temp / 100) * 240; // 240 (blue) to 0 (red)

    // Saturation: higher temp = more saturated
    const saturation = Math.max(30, (temp / 100) * 80 + 20);

    // Lightness: higher temp = lighter (more vibrant), lower = darker
    let lightness = (temp / 100) * 40 + 30;

    // Cold state styling: reduce saturation, add blue tint
    if (state === 'cold') {
      lightness = Math.max(lightness - 10, 20);
      return {
        hue: 210, // Icy blue
        saturation: 60,
        lightness: lightness,
        hexColor: this._hslToHex(210, 60, lightness)
      };
    }

    return {
      hue: hue,
      saturation: saturation,
      lightness: lightness,
      hexColor: this._hslToHex(hue, saturation, lightness)
    };
  }

  /**
   * Validate demonstration strength value
   * @param {string} demonstration - Value to check
   * @returns {boolean} True if valid
   */
  isValidDemonstration(demonstration) {
    return ['small', 'medium', 'strong'].includes(demonstration);
  }

  /**
   * Get statistics for a focus based on check-ins
   * @param {array} checkins - Array of check-in objects for a focus
   * @returns {object} { totalCheckins, averagePoints, lastCheckinDate, streak }
   */
  getCheckInStatistics(checkins) {
    if (!checkins || checkins.length === 0) {
      return {
        totalCheckins: 0,
        averagePoints: 0,
        lastCheckinDate: null,
        streak: 0
      };
    }

    // Sort by timestamp descending
    const sorted = [...checkins].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    // Calculate average points
    const averagePoints = Math.round(
      sorted.reduce((sum, c) => sum + c.points, 0) / sorted.length
    );

    // Get last check-in date
    const lastCheckinDate = sorted[0].timestamp.split('T')[0];

    // Calculate streak (consecutive days with at least one check-in)
    let streak = 0;
    let currentDate = new Date();
    currentDate.setHours(0, 0, 0, 0);

    for (const checkin of sorted) {
      const checkinDate = new Date(checkin.timestamp);
      checkinDate.setHours(0, 0, 0, 0);

      const dayDiff = (currentDate - checkinDate) / (1000 * 60 * 60 * 24);

      if (dayDiff === streak) {
        streak++;
      } else {
        break;
      }
    }

    return {
      totalCheckins: checkins.length,
      averagePoints: averagePoints,
      lastCheckinDate: lastCheckinDate,
      streak: streak
    };
  }

  // ===== PRIVATE HELPER METHODS =====

  /**
   * Clamp temperature to valid range [0, 100]
   * @private
   * @param {number} temp - Temperature to clamp
   * @returns {number} Clamped value
   */
  _clampTemp(temp) {
    return Math.max(this.MIN_TEMP, Math.min(this.MAX_TEMP, Math.round(temp)));
  }

  /**
   * Generate random integer in range [min, max] inclusive
   * @private
   * @param {number} min - Minimum value
   * @param {number} max - Maximum value
   * @returns {number} Random integer
   */
  _randomInRange(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Convert HSL to hex color
   * @private
   * @param {number} h - Hue (0-360)
   * @param {number} s - Saturation (0-100)
   * @param {number} l - Lightness (0-100)
   * @returns {string} Hex color code
   */
  _hslToHex(h, s, l) {
    s /= 100;
    l /= 100;

    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;

    let r = 0, g = 0, b = 0;

    if (h >= 0 && h < 60) {
      r = c; g = x; b = 0;
    } else if (h >= 60 && h < 120) {
      r = x; g = c; b = 0;
    } else if (h >= 120 && h < 180) {
      r = 0; g = c; b = x;
    } else if (h >= 180 && h < 240) {
      r = 0; g = x; b = c;
    } else if (h >= 240 && h < 300) {
      r = x; g = 0; b = c;
    } else if (h >= 300 && h < 360) {
      r = c; g = 0; b = x;
    }

    const toHex = (val) => {
      const hex = Math.round((val + m) * 255).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };

    return '#' + toHex(r) + toHex(g) + toHex(b);
  }
}

// Initialize global instance
const temperatureEngine = new TemperatureEngine();
