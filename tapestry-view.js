/**
 * TapestryView - Timeline visualization of temperature progression
 * Renders a "woven tapestry" of threads representing categories and foci
 */

class TapestryView {
  constructor(containerId = 'tapestry-container') {
    this.container = document.getElementById(containerId);
    this.cellSize = 20; // pixels per cell
    this.cellGap = 2; // pixels between cells
    this.daysPerRow = 7; // columns: Mon-Sun
    this.animationDuration = 300; // milliseconds for transitions
  }

  /**
   * Render the full tapestry visualization
   * @param {object} data - User data object from DataManager
   */
  render(data) {
    if (!this.container) {
      console.error('Tapestry container not found');
      return;
    }

    this.container.innerHTML = '';

    if (!data || !data.categories || data.categories.length === 0) {
      this.container.innerHTML = '<div class="tapestry-empty">No data to display yet. Complete your first check-in!</div>';
      return;
    }

    // Create SVG container
    const svg = this._createSVG(data);
    this.container.appendChild(svg);
  }

  /**
   * Create SVG element with tapestry visualization
   * @private
   * @param {object} data - User data
   * @returns {SVGElement} SVG containing the tapestry
   */
  _createSVG(data) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'tapestry-svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', 'auto');
    svg.setAttribute('viewBox', `0 0 700 ${this._calculateSVGHeight(data)}`);

    // Draw title
    const title = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    title.setAttribute('x', '350');
    title.setAttribute('y', '30');
    title.setAttribute('text-anchor', 'middle');
    title.setAttribute('class', 'tapestry-title');
    title.textContent = 'Your Tapestry';
    svg.appendChild(title);

    // Draw each category as a horizontal section
    let yOffset = 60;

    for (const category of data.categories) {
      const sectionHeight = this._drawCategorySection(svg, category, yOffset, data);
      yOffset += sectionHeight + 40; // Add spacing between categories
    }

    // Draw legend
    this._drawLegend(svg, yOffset);

    return svg;
  }

  /**
   * Draw a single category section in the tapestry
   * @private
   * @param {SVGElement} svg - SVG to draw on
   * @param {object} category - Category object with foci
   * @param {number} yOffset - Y position to start drawing
   * @param {object} data - Full user data
   * @returns {number} Height of this section
   */
  _drawCategorySection(svg, category, yOffset, data) {
    const categoryLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    categoryLabel.setAttribute('x', '10');
    categoryLabel.setAttribute('y', yOffset + 20);
    categoryLabel.setAttribute('class', 'tapestry-category-label');
    categoryLabel.textContent = category.name;
    svg.appendChild(categoryLabel);

    // Temperature bar for category
    const tempBarY = yOffset + 5;
    const tempBarWidth = (category.temperature / 100) * 100;
    const tempBar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    tempBar.setAttribute('x', '150');
    tempBar.setAttribute('y', tempBarY);
    tempBar.setAttribute('width', tempBarWidth);
    tempBar.setAttribute('height', '15');
    tempBar.setAttribute('class', 'tapestry-temp-bar');

    const color = temperatureEngine.getTemperatureColor(category.temperature, 'normal');
    tempBar.setAttribute('fill', color.hexColor);
    svg.appendChild(tempBar);

    // Temperature text
    const tempText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    tempText.setAttribute('x', '260');
    tempText.setAttribute('y', tempBarY + 12);
    tempText.setAttribute('class', 'tapestry-temp-text');
    tempText.textContent = Math.round(category.temperature);
    svg.appendChild(tempText);

    // Draw foci grid for this category
    let focusYOffset = yOffset + 35;

    for (const focus of category.foci) {
      const focusHeight = this._drawFocusTimeline(svg, focus, focusYOffset, category, data);
      focusYOffset += focusHeight + 5;
    }

    return focusYOffset - yOffset;
  }

  /**
   * Draw timeline grid for a single focus
   * @private
   * @param {SVGElement} svg - SVG to draw on
   * @param {object} focus - Focus object
   * @param {number} yOffset - Y position to start
   * @param {object} category - Parent category
   * @param {object} data - Full user data
   * @returns {number} Height used
   */
  _drawFocusTimeline(svg, focus, yOffset, category, data) {
    // Focus name label
    const focusLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    focusLabel.setAttribute('x', '10');
    focusLabel.setAttribute('y', yOffset + 12);
    focusLabel.setAttribute('class', 'tapestry-focus-label');
    focusLabel.textContent = focus.name.substring(0, 20) + (focus.name.length > 20 ? '...' : '');
    svg.appendChild(focusLabel);

    // Get check-ins for this focus, sorted by date
    const focusCheckins = data.checkins.filter(c => c.focusId === focus.id);
    const checkinsByDate = this._groupCheckinsByDate(focusCheckins);

    // Get date range (last 52 weeks or from first check-in)
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 364); // 52 weeks

    // Draw grid cells
    let cellX = 150;
    const cellY = yOffset;
    let currentDate = new Date(startDate);

    while (currentDate <= endDate) {
      const dateString = currentDate.toISOString().split('T')[0];
      const dayOfWeek = currentDate.getDay();

      // Wrap to next row after Sunday
      if (dayOfWeek === 1 && cellX > 150) {
        cellX = 150;
        cellY += this.cellSize + this.cellGap;
      }

      const checkins = checkinsByDate[dateString] || [];
      const avgTemp = this._calculateDayTemperature(checkins, focus);

      // Draw cell
      const cell = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      cell.setAttribute('x', cellX);
      cell.setAttribute('y', cellY);
      cell.setAttribute('width', this.cellSize);
      cell.setAttribute('height', this.cellSize);
      cell.setAttribute('class', 'tapestry-cell');

      // Color based on temperature (or gray if no activity)
      if (checkins.length > 0) {
        const color = temperatureEngine.getTemperatureColor(avgTemp, focus.state);
        cell.setAttribute('fill', color.hexColor);
        cell.setAttribute('data-temp', Math.round(avgTemp));
      } else {
        cell.setAttribute('fill', '#e8e8e8');
        cell.setAttribute('data-temp', 0);
      }

      // Add hover tooltip
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      const tooltipText = checkins.length > 0
        ? `${dateString}: ${checkins.length} check-in(s)`
        : `${dateString}: no activity`;
      title.textContent = tooltipText;
      cell.appendChild(title);

      svg.appendChild(cell);

      cellX += this.cellSize + this.cellGap;
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return this.cellSize;
  }

  /**
   * Group check-ins by date for quick lookup
   * @private
   * @param {array} checkins - Array of check-in objects
   * @returns {object} Map of date string to array of check-ins
   */
  _groupCheckinsByDate(checkins) {
    const grouped = {};

    for (const checkin of checkins) {
      const dateString = checkin.timestamp.split('T')[0];
      if (!grouped[dateString]) {
        grouped[dateString] = [];
      }
      grouped[dateString].push(checkin);
    }

    return grouped;
  }

  /**
   * Calculate representative temperature for a day based on check-ins
   * @private
   * @param {array} checkins - Check-ins for that day
   * @param {object} focus - Focus object (for weighted calculation)
   * @returns {number} Temperature representation (0-100)
   */
  _calculateDayTemperature(checkins, focus) {
    if (checkins.length === 0) return 0;

    // Simple approach: average of points awarded
    const avgPoints = checkins.reduce((sum, c) => sum + c.points, 0) / checkins.length;

    // Map to temperature scale (assuming max point range is ~20)
    return Math.min(100, (avgPoints / 20) * 100);
  }

  /**
   * Draw legend showing color meaning
   * @private
   * @param {SVGElement} svg - SVG to draw on
   * @param {number} yOffset - Y position to start legend
   */
  _drawLegend(svg, yOffset) {
    const legendGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    legendGroup.setAttribute('class', 'tapestry-legend');

    // Title
    const title = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    title.setAttribute('x', '10');
    title.setAttribute('y', yOffset);
    title.setAttribute('class', 'tapestry-legend-title');
    title.textContent = 'Temperature Scale:';
    legendGroup.appendChild(title);

    // Cold, warm, hot examples
    const examples = [
      { temp: 20, label: 'Cold' },
      { temp: 50, label: 'Neutral' },
      { temp: 80, label: 'Warm' },
      { temp: 100, label: 'Hot' }
    ];

    let xPos = 10;
    for (const example of examples) {
      // Color box
      const box = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      box.setAttribute('x', xPos);
      box.setAttribute('y', yOffset + 20);
      box.setAttribute('width', '20');
      box.setAttribute('height', '20');

      const color = temperatureEngine.getTemperatureColor(example.temp, 'normal');
      box.setAttribute('fill', color.hexColor);
      legendGroup.appendChild(box);

      // Label
      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', xPos + 25);
      label.setAttribute('y', yOffset + 35);
      label.setAttribute('class', 'tapestry-legend-label');
      label.textContent = example.label;
      legendGroup.appendChild(label);

      xPos += 120;
    }

    svg.appendChild(legendGroup);
  }

  /**
   * Calculate SVG height based on content
   * @private
   * @param {object} data - User data
   * @returns {number} Height in pixels
   */
  _calculateSVGHeight(data) {
    // Rough estimate: 60 (title) + (categories * 150) + legend (100)
    const numCategories = data.categories.length;
    const totalFoci = data.categories.reduce((sum, cat) => sum + cat.foci.length, 0);

    return 60 + (totalFoci * 40) + 150;
  }

  /**
   * Show focus details on click
   * Phase 2: Implement modal or sidebar with detailed stats
   * @param {string} focusId - Focus to show
   */
  showFocusDetails(focusId) {
    console.log('[TAPESTRY] Show details for focus:', focusId);
    console.log('[TAPESTRY] Phase 2: Implement detailed view');
  }

  /**
   * Export tapestry as image
   * Phase 2: Implement SVG to PNG conversion
   */
  exportAsImage() {
    console.log('[TAPESTRY] Export as image not yet implemented');
    console.log('[TAPESTRY] Phase 2: Convert SVG to PNG and download');
  }

  /**
   * Print tapestry
   */
  print() {
    if (this.container && this.container.querySelector('svg')) {
      window.print();
    }
  }
}

// Initialize global instance
const tapestryView = new TapestryView('tapestry-container');
