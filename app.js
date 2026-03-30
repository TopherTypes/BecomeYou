/**
 * Application Controller - Orchestrates all BecomeYou functionality
 * Handles routing, state management, user interactions, and data coordination
 */

class Application {
  constructor() {
    this.currentScreen = 'dashboard';
    this.currentStep = 0;
    this.selectedFocusId = null;
    this.selectedCategoryId = null;
    this.selectedDemonstration = null;
    this.onboardingData = null;
    this.initialized = false;
  }

  /**
   * Initialize application on page load
   */
  init() {
    console.log('[APP] Initializing application...');

    // Initialize data manager
    dataManager.init();

    // Apply decay to all foci based on time since last update
    dataManager.applyDecayToAllFoci();

    // Set up storage listeners for cross-tab sync
    syncManager.setupStorageListeners();

    // Set up sync event handlers
    this._setupSyncEventHandlers();

    // Check if user has completed onboarding
    const hasUserData = dataManager.getCategories().some(cat => cat.foci.length > 0);

    if (!hasUserData) {
      // First-time user: show onboarding
      this.showScreen('onboarding');
      this.renderOnboardingStep();
    } else {
      // Returning user: show dashboard
      this.showScreen('dashboard');
      this.renderDashboard();

      // If sync is enabled, pull latest data from cloud
      if (syncManager.syncEnabled) {
        this._syncFromCloud();
      }
    }

    this.initialized = true;
  }

  /**
   * Show a specific screen
   * @param {string} screenId - 'onboarding', 'dashboard', 'tapestry', or 'settings'
   */
  showScreen(screenId) {
    // Hide all screens
    document.querySelectorAll('.screen').forEach(screen => {
      screen.classList.remove('active');
    });

    // Show selected screen
    const screen = document.getElementById(screenId + '-screen');
    if (screen) {
      screen.classList.add('active');
    }

    this.currentScreen = screenId;

    // Render appropriate view
    if (screenId === 'dashboard') {
      this.renderDashboard();
    } else if (screenId === 'tapestry') {
      this.renderTapestry();
    } else if (screenId === 'settings') {
      this.renderSettings();
    }
  }

  /**
   * Navigate to next onboarding step
   */
  nextStep() {
    if (this.currentStep < 3) {
      this.currentStep++;
      this.renderOnboardingStep();
    }
  }

  /**
   * Navigate to previous onboarding step
   */
  previousStep() {
    if (this.currentStep > 0) {
      this.currentStep--;
      this.renderOnboardingStep();
    }
  }

  /**
   * Render current onboarding step
   */
  renderOnboardingStep() {
    // Hide all steps
    document.querySelectorAll('.onboarding-step').forEach(step => {
      step.classList.remove('active');
    });

    // Show current step
    const step = document.getElementById('step-' + this.currentStep);
    if (step) {
      step.classList.add('active');
    }

    // Update step indicators
    document.querySelectorAll('.step-indicator-dot').forEach((dot, idx) => {
      dot.classList.toggle('active', idx === this.currentStep);
    });

    // Render step-specific content
    switch (this.currentStep) {
      case 0:
        // Welcome step (no content needed)
        break;
      case 1:
        this.renderCategoryStep();
        break;
      case 2:
        this.renderFocusDefinitionStep();
        break;
      case 3:
        this.renderWeightAllocationStep();
        break;
    }
  }

  /**
   * Render category selection step
   */
  renderCategoryStep() {
    const grid = document.getElementById('category-grid-view');
    if (!grid) return;

    grid.innerHTML = '';
    const categories = dataManager.getCategories();

    for (const category of categories) {
      const card = document.createElement('div');
      card.className = 'category-card selected'; // All selected by default
      card.innerHTML = `
        <div class="category-card-content">
          <h3>${category.name}</h3>
          <p>${category.description}</p>
        </div>
      `;
      grid.appendChild(card);
    }
  }

  /**
   * Render focus definition step
   */
  renderFocusDefinitionStep() {
    const container = document.getElementById('focus-inputs');
    if (!container) return;

    container.innerHTML = '';
    const categories = dataManager.getCategories();

    for (const category of categories) {
      const group = document.createElement('div');
      group.className = 'focus-input-group';
      group.innerHTML = `
        <h4>${category.name}</h4>
        <p style="font-size: 0.875rem; margin-bottom: 1rem;">Define 1-5 qualities you want to embody:</p>
      `;

      // Add input fields for up to 5 foci
      for (let i = 0; i < 3; i++) { // Start with 3 inputs, expand as needed
        const input = document.createElement('input');
        input.type = 'text';
        input.id = `focus-${category.id}-${i}`;
        input.placeholder = `Quality ${i + 1} (e.g., "Consistent gym habit")`;
        input.style.marginBottom = '0.5rem';
        group.appendChild(input);
      }

      container.appendChild(group);
    }
  }

  /**
   * Render weight allocation step
   */
  renderWeightAllocationStep() {
    const container = document.getElementById('weight-inputs');
    if (!container) return;

    container.innerHTML = '';
    const categories = dataManager.getCategories();

    for (const category of categories) {
      const group = document.createElement('div');
      group.className = 'focus-input-group';
      group.innerHTML = `<h4>${category.name}</h4>`;

      // Collect focus inputs for this category
      const focusInputs = [];
      for (let i = 0; i < 3; i++) {
        const input = document.getElementById(`focus-${category.id}-${i}`);
        if (input && input.value.trim()) {
          focusInputs.push(input.value.trim());
        }
      }

      if (focusInputs.length === 0) {
        group.innerHTML += '<p style="color: var(--text-secondary);">No foci defined for this category.</p>';
      } else {
        // Create weight sliders for each focus
        for (let i = 0; i < focusInputs.length; i++) {
          const subgroup = document.createElement('div');
          subgroup.style.marginBottom = '1rem';

          const label = document.createElement('label');
          label.htmlFor = `weight-${category.id}-${i}`;
          label.textContent = `${focusInputs[i]} (%)`;
          subgroup.appendChild(label);

          const input = document.createElement('input');
          input.type = 'range';
          input.id = `weight-${category.id}-${i}`;
          input.className = 'weight-slider';
          input.min = '0';
          input.max = '100';
          input.value = Math.floor(100 / focusInputs.length); // Equal distribution
          subgroup.appendChild(input);

          const display = document.createElement('div');
          display.style.fontSize = '0.875rem';
          display.style.color = 'var(--text-secondary)';
          display.textContent = input.value + '%';

          input.addEventListener('input', (e) => {
            display.textContent = e.target.value + '%';
          });

          subgroup.appendChild(display);
          group.appendChild(subgroup);
        }

        const weightSum = document.createElement('div');
        weightSum.id = `weight-sum-${category.id}`;
        weightSum.style.fontSize = '0.875rem';
        weightSum.style.fontWeight = '500';
        weightSum.style.color = 'var(--text-secondary)';
        weightSum.textContent = 'Sum: 100%';
        group.appendChild(weightSum);
      }

      container.appendChild(group);
    }
  }

  /**
   * Complete onboarding and save user data
   */
  completeOnboarding() {
    // Collect focus data from form inputs
    const categories = dataManager.getCategories();
    let isValid = true;
    let focusCount = 0;

    for (const category of categories) {
      const foci = [];

      // Collect foci
      for (let i = 0; i < 3; i++) {
        const input = document.getElementById(`focus-${category.id}-${i}`);
        if (input && input.value.trim()) {
          const focusName = input.value.trim();
          foci.push({
            id: this._generateId(focusName),
            name: focusName,
            weight: 0, // Will be set below
            temperature: 50,
            lastUpdated: new Date().toISOString(),
            state: 'normal',
            coldSince: null
          });
          focusCount++;
        }
      }

      // Validate that category has at least 1 focus
      if (foci.length === 0) {
        alert(`Please define at least one quality for ${category.name}`);
        isValid = false;
        break;
      }

      // Collect weights
      let totalWeight = 0;
      for (let i = 0; i < foci.length; i++) {
        const weightInput = document.getElementById(`weight-${category.id}-${i}`);
        if (weightInput) {
          const weight = parseInt(weightInput.value) / 100;
          foci[i].weight = weight;
          totalWeight += weight;
        }
      }

      // Validate weights sum to 1.0
      if (Math.abs(totalWeight - 1.0) > 0.01) {
        alert(`Weights for ${category.name} must sum to 100%. Current sum: ${Math.round(totalWeight * 100)}%`);
        isValid = false;
        break;
      }

      category.foci = foci;
    }

    if (!isValid || focusCount === 0) {
      return;
    }

    // Save user data
    if (dataManager.initializeUserData(categories)) {
      console.log('[APP] Onboarding completed successfully');
      this.showScreen('dashboard');
      this.renderDashboard();
    } else {
      alert('Error saving your data. Please try again.');
    }
  }

  /**
   * Render dashboard (daily check-in view)
   */
  renderDashboard() {
    const focusList = document.getElementById('focus-list');
    if (!focusList) return;

    focusList.innerHTML = '';
    const categories = dataManager.getCategories();

    for (const category of categories) {
      // Category header
      const categoryHeader = document.createElement('div');
      categoryHeader.style.gridColumn = 'span 100';
      categoryHeader.innerHTML = `
        <h3 style="margin: 1.5rem 0 0.5rem 0; color: var(--primary);">${category.name}</h3>
      `;
      focusList.appendChild(categoryHeader);

      // Foci cards
      for (const focus of category.foci) {
        const card = document.createElement('div');
        card.className = 'focus-card';
        if (focus.state === 'cold') {
          card.style.opacity = '0.8';
        }

        const temp = Math.round(focus.temperature);
        const isCold = focus.state === 'cold';
        const tempColor = temperatureEngine.getTemperatureColor(temp, focus.state).hexColor;

        card.innerHTML = `
          <div class="focus-card-left">
            <h4>${focus.name}</h4>
            <p>${this._getTimeAgoText(focus.lastUpdated)}${isCold ? ' • 🧊 Cold' : ''}</p>
          </div>
          <div class="focus-temperature">
            <div class="temperature-badge" style="background-color: ${tempColor}; color: white;">
              ${temp}°
            </div>
          </div>
        `;

        card.addEventListener('click', () => {
          this.selectFocusForCheckin(focus.id, category.id, focus.name);
        });

        focusList.appendChild(card);
      }
    }
  }

  /**
   * Select a focus for check-in
   */
  selectFocusForCheckin(focusId, categoryId, focusName) {
    this.selectedFocusId = focusId;
    this.selectedCategoryId = categoryId;
    this.selectedDemonstration = null;

    // Show check-in form
    const formContainer = document.getElementById('checkin-form-container');
    const formTitle = document.getElementById('checkin-form-title');

    if (formContainer && formTitle) {
      formTitle.textContent = `Rate Your Demonstration: ${focusName}`;
      formContainer.style.display = 'block';

      // Clear previous inputs
      const noteInput = document.getElementById('checkin-note');
      if (noteInput) {
        noteInput.value = '';
      }

      // Scroll to form
      formContainer.scrollIntoView({ behavior: 'smooth' });
    }
  }

  /**
   * Select demonstration strength
   */
  selectDemonstration(strength) {
    this.selectedDemonstration = strength;

    // Update button styling
    document.querySelectorAll('.demonstration-buttons button').forEach(btn => {
      btn.style.opacity = '0.6';
    });

    event.target.closest('button').style.opacity = '1';
  }

  /**
   * Cancel check-in form
   */
  cancelCheckin() {
    this.selectedFocusId = null;
    this.selectedCategoryId = null;
    this.selectedDemonstration = null;

    const formContainer = document.getElementById('checkin-form-container');
    if (formContainer) {
      formContainer.style.display = 'none';
    }
  }

  /**
   * Submit check-in
   */
  submitCheckin() {
    if (!this.selectedFocusId || !this.selectedDemonstration) {
      alert('Please select a demonstration strength');
      return;
    }

    const focus = dataManager.getFocus(this.selectedCategoryId, this.selectedFocusId);
    if (!focus) {
      alert('Focus not found');
      return;
    }

    // Get note
    const noteInput = document.getElementById('checkin-note');
    const note = noteInput ? noteInput.value : '';

    // Calculate points using temperature engine
    const isCold = focus.state === 'cold';
    const pointsResult = temperatureEngine.applyCheckIn(
      focus.temperature,
      this.selectedDemonstration,
      isCold
    );

    // Add check-in to data
    const success = dataManager.addCheckIn(
      this.selectedCategoryId,
      this.selectedFocusId,
      this.selectedDemonstration,
      pointsResult.points,
      note
    );

    if (success) {
      // Show feedback
      this.showFeedback(
        `success`,
        `✓ Great! You earned +${pointsResult.points} points. ${focus.name} is now at ${focus.temperature + pointsResult.points}°`
      );

      // Reset form and refresh UI
      this.cancelCheckin();
      this.renderDashboard();

      // Sync check-in to cloud if sync is enabled (debounced)
      if (syncManager.syncEnabled) {
        const data = dataManager.loadData();
        const syncKey = syncManager.getSyncKey();
        syncManager.debouncedPush(syncKey, data);
      }

      // Clear feedback after 3 seconds
      setTimeout(() => {
        this.clearFeedback();
      }, 3000);
    } else {
      this.showFeedback('error', 'Error saving check-in. Please try again.');
    }
  }

  /**
   * Render tapestry visualization
   */
  renderTapestry() {
    const data = dataManager.loadData();
    if (data) {
      tapestryView.render(data);
    }
  }

  /**
   * Render settings view
   */
  renderSettings() {
    const data = dataManager.loadData();

    // Display device SyncKey for cross-device sync
    const syncKeyDisplay = document.getElementById('sync-key-display');
    if (syncKeyDisplay) {
      const deviceSyncKey = syncManager.getSyncKey();

      // Create SyncKey display with controls
      syncKeyDisplay.innerHTML = `
        <div style="background: var(--bg-secondary); padding: 1rem; border-radius: 0.5rem; margin-bottom: 1rem;">
          <div style="display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem;">
            <code style="flex: 1; word-break: break-all; font-size: 0.875rem; color: var(--text-primary);">${deviceSyncKey}</code>
            <button id="copy-synckey-btn" class="btn-secondary" style="white-space: nowrap; padding: 0.5rem 1rem; font-size: 0.875rem;">Copy</button>
          </div>
          <p style="font-size: 0.75rem; color: var(--text-secondary); margin: 0;">This is your device's unique sync key</p>
        </div>
        <div style="display: flex; gap: 0.5rem;">
          <button id="regenerate-synckey-btn" class="btn-secondary" style="flex: 1; padding: 0.75rem;">Generate New Key</button>
          <button id="manual-synckey-btn" class="btn-secondary" style="flex: 1; padding: 0.75rem;">Enter Existing Key</button>
        </div>
        <div id="synckey-input-area" style="display: none; margin-top: 1rem;"></div>
      `;

      // Set up SyncKey control event listeners
      this._setupSyncKeyControls();
    }

    // Set up sync controls
    this._setupSyncControls();
  }

  /**
   * Export user data as JSON
   */
  exportData() {
    const data = dataManager.exportData();
    if (!data) {
      alert('No data to export');
      return;
    }

    // Create download link
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `becomeyou-backup-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    this.showFeedback('success', 'Data exported successfully!');
  }

  /**
   * Factory reset - clear all data
   */
  factoryReset() {
    if (!confirm('Are you sure? This will delete all your data and cannot be undone.')) {
      return;
    }

    if (dataManager.clearAllData()) {
      location.reload();
    } else {
      alert('Error clearing data');
    }
  }

  /**
   * Show feedback message
   */
  showFeedback(type, message) {
    const feedbackArea = document.getElementById('feedback-area');
    if (!feedbackArea) return;

    const feedback = document.createElement('div');
    feedback.className = `feedback ${type}`;
    feedback.textContent = message;
    feedbackArea.appendChild(feedback);
  }

  /**
   * Clear feedback messages
   */
  clearFeedback() {
    const feedbackArea = document.getElementById('feedback-area');
    if (feedbackArea) {
      feedbackArea.innerHTML = '';
    }
  }

  // ===== SYNC HELPER METHODS =====

  /**
   * Set up sync event handlers
   * Listens for sync-complete, sync-conflict, and sync-enabled/disabled events
   * @private
   */
  _setupSyncEventHandlers() {
    window.addEventListener('sync-complete', (event) => {
      const operation = event.detail?.operation || 'unknown';
      console.log(`[APP] Sync ${operation} completed`);
      this._updateSyncStatus();
    });

    window.addEventListener('sync-conflict', async (event) => {
      const { localData, remoteData } = event.detail;
      console.log('[APP] Sync conflict detected');

      // Show conflict resolution dialog
      const merged = await syncManager.resolveConflict(localData, remoteData);
      if (dataManager.mergeData(merged)) {
        this.showFeedback('info', 'Data synchronized from cloud');
        this.renderDashboard();
      }
    });

    window.addEventListener('data-updated', (event) => {
      if (event.detail?.source === 'storage-event') {
        console.log('[APP] Data updated from another tab');
        // Refresh UI without triggering sync (other tab handles it)
        this.renderDashboard();
      }
    });

    window.addEventListener('sync-enabled', () => {
      this._updateSyncStatus();
    });

    window.addEventListener('sync-disabled', () => {
      this._updateSyncStatus();
    });
  }

  /**
   * Set up SyncKey management controls
   * @private
   */
  _setupSyncKeyControls() {
    // Copy button
    const copySyncKeyBtn = document.getElementById('copy-synckey-btn');
    if (copySyncKeyBtn) {
      copySyncKeyBtn.addEventListener('click', () => {
        const syncKey = syncManager.getSyncKey();
        navigator.clipboard.writeText(syncKey).then(() => {
          this.showFeedback('success', 'Sync key copied to clipboard!');
          copySyncKeyBtn.textContent = 'Copied!';
          setTimeout(() => {
            copySyncKeyBtn.textContent = 'Copy';
          }, 2000);
        }).catch(() => {
          this.showFeedback('error', 'Failed to copy sync key');
        });
      });
    }

    // Regenerate key button
    const regenerateSyncKeyBtn = document.getElementById('regenerate-synckey-btn');
    if (regenerateSyncKeyBtn) {
      regenerateSyncKeyBtn.addEventListener('click', () => {
        if (confirm('Generate a new sync key? Your current key will no longer work on other devices.')) {
          const newKey = syncManager.regenerateSyncKey();
          this.showFeedback('info', 'New sync key generated');
          this.renderSettings(); // Refresh to show new key
        }
      });
    }

    // Manual entry button
    const manualSyncKeyBtn = document.getElementById('manual-synckey-btn');
    const syncKeyInputArea = document.getElementById('synckey-input-area');
    if (manualSyncKeyBtn && syncKeyInputArea) {
      manualSyncKeyBtn.addEventListener('click', () => {
        if (manualSyncKeyBtn.textContent === 'Enter Existing Key') {
          // Show input form
          syncKeyInputArea.innerHTML = `
            <div style="display: flex; gap: 0.5rem;">
              <input type="text" id="manual-synckey-input" placeholder="Paste your sync key here"
                     style="flex: 1; padding: 0.75rem; border: 1px solid var(--border-color); border-radius: 0.25rem; font-family: monospace; font-size: 0.875rem;" />
              <button id="confirm-synckey-btn" class="btn-primary" style="padding: 0.75rem 1.5rem;">Confirm</button>
              <button id="cancel-synckey-btn" class="btn-secondary" style="padding: 0.75rem 1.5rem;">Cancel</button>
            </div>
          `;
          manualSyncKeyBtn.textContent = 'Cancel Entry';

          // Confirm button
          const confirmBtn = document.getElementById('confirm-synckey-btn');
          if (confirmBtn) {
            confirmBtn.addEventListener('click', () => {
              const input = document.getElementById('manual-synckey-input');
              const syncKey = input.value.trim();
              if (syncManager.setSyncKey(syncKey)) {
                this.showFeedback('success', 'Sync key updated');
                this.renderSettings(); // Refresh
              } else {
                this.showFeedback('error', 'Invalid sync key format. Must be a valid UUID v4.');
              }
            });
          }

          // Cancel button
          const cancelBtn = document.getElementById('cancel-synckey-btn');
          if (cancelBtn) {
            cancelBtn.addEventListener('click', () => {
              syncKeyInputArea.innerHTML = '';
              manualSyncKeyBtn.textContent = 'Enter Existing Key';
            });
          }
        }
      });
    }
  }

  /**
   * Set up sync control UI elements
   * @private
   */
  _setupSyncControls() {
    const syncToggle = document.getElementById('sync-toggle');
    const manualSyncBtn = document.getElementById('manual-sync-btn');

    if (syncToggle) {
      syncToggle.checked = syncManager.syncEnabled;

      syncToggle.addEventListener('change', (e) => {
        if (e.target.checked) {
          syncManager.enableSync();
          const data = dataManager.loadData();
          const syncKey = syncManager.getSyncKey();
          syncManager.pushToCloud(syncKey, data);
          this.showFeedback('success', 'Cloud sync enabled');
        } else {
          syncManager.disableSync();
          this.showFeedback('info', 'Cloud sync disabled');
        }
        this._updateSyncStatus();
      });
    }

    if (manualSyncBtn) {
      manualSyncBtn.addEventListener('click', () => {
        this._performManualSync();
      });

      // Enable/disable button based on sync status
      if (syncManager.syncEnabled) {
        manualSyncBtn.disabled = false;
        manualSyncBtn.style.opacity = '1';
        manualSyncBtn.style.cursor = 'pointer';
      }
    }

    this._updateSyncStatus();
  }

  /**
   * Perform manual sync
   * @private
   */
  async _performManualSync() {
    const data = dataManager.loadData();
    const syncKey = syncManager.getSyncKey();
    const manualSyncBtn = document.getElementById('manual-sync-btn');

    if (manualSyncBtn) {
      manualSyncBtn.disabled = true;
      manualSyncBtn.textContent = 'Syncing...';
    }

    try {
      const result = await syncManager.syncData(syncKey, data);
      if (result !== data) {
        dataManager.mergeData(result);
        this.renderDashboard();
      }
      this.showFeedback('success', 'Sync completed');
    } catch (error) {
      console.error('[APP] Manual sync failed:', error);
      this.showFeedback('error', 'Sync failed. Check your connection and try again.');
    } finally {
      if (manualSyncBtn) {
        manualSyncBtn.disabled = false;
        manualSyncBtn.textContent = 'Sync Now';
      }
      this._updateSyncStatus();
    }
  }

  /**
   * Sync data from cloud on app startup/focus
   * @private
   */
  async _syncFromCloud() {
    const data = dataManager.loadData();
    const syncKey = syncManager.getSyncKey();
    try {
      const remote = await syncManager.pullFromCloud(syncKey, data);
      if (remote && remote !== data) {
        const merged = await syncManager.resolveConflict(data, remote);
        if (dataManager.mergeData(merged)) {
          this.renderDashboard();
        }
      }
    } catch (error) {
      console.error('[APP] Error syncing from cloud:', error);
    }
  }

  /**
   * Update sync status display
   * @private
   */
  _updateSyncStatus() {
    const syncStatus = document.getElementById('sync-status');
    const manualSyncBtn = document.getElementById('manual-sync-btn');

    if (syncStatus) {
      if (syncManager.syncEnabled) {
        if (syncManager.lastSyncTime) {
          const lastSync = new Date(syncManager.lastSyncTime);
          syncStatus.textContent = `✓ Last synced ${this._formatTime(lastSync)}`;
          syncStatus.style.color = 'var(--success-color, #4ade80)';
        } else {
          syncStatus.textContent = '○ Ready to sync';
          syncStatus.style.color = 'var(--text-secondary)';
        }
      } else {
        syncStatus.textContent = '○ Sync disabled';
        syncStatus.style.color = 'var(--text-secondary)';
      }
    }

    if (manualSyncBtn) {
      if (syncManager.syncEnabled) {
        manualSyncBtn.disabled = false;
        manualSyncBtn.style.opacity = '1';
        manualSyncBtn.style.cursor = 'pointer';
      } else {
        manualSyncBtn.disabled = true;
        manualSyncBtn.style.opacity = '0.5';
        manualSyncBtn.style.cursor = 'not-allowed';
      }
    }
  }

  // ===== PRIVATE HELPER METHODS =====

  /**
   * Generate kebab-case ID from text
   * @private
   */
  _generateId(text) {
    return text
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim();
  }

  /**
   * Get human-readable time ago text
   * @private
   */
  _getTimeAgoText(isoDateString) {
    const then = new Date(isoDateString);
    const now = new Date();
    const seconds = Math.floor((now - then) / 1000);

    if (seconds < 60) {
      return 'just now';
    }

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
      return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
    }

    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    }

    const days = Math.floor(hours / 24);
    if (days < 7) {
      return `${days} day${days > 1 ? 's' : ''} ago`;
    }

    if (days < 30) {
      const weeks = Math.floor(days / 7);
      return `${weeks} week${weeks > 1 ? 's' : ''} ago`;
    }

    return then.toLocaleDateString();
  }
}

// Initialize application when DOM is ready
const app = new Application();

document.addEventListener('DOMContentLoaded', () => {
  app.init();
});
