# Phase 2 Cloud Sync Testing Guide

This document provides comprehensive testing procedures for the Phase 2 cloud synchronization feature.

## Prerequisites

- BecomeYou app running locally (Phase 1 fully functional)
- Cloudflare Workers account set up
- Two browsers or browser tabs for multi-device testing
- Network throttling tools (DevTools Network tab)

## Unit Tests

### Running Sync Manager Tests

```bash
# Install Jest (if not already installed)
npm install --save-dev jest

# Run SyncManager tests
jest tests/sync.test.js

# Run validation tests
jest tests/validation.test.js

# Run all tests
npm test
```

### Test Coverage

- **sync.test.js**: 25+ test cases covering:
  - Request handling (headers, timeout, error handling)
  - Push functionality (checksums, cooldowns, retries, 409 conflicts)
  - Pull functionality (timestamp comparison, skipping downloads)
  - Conflict resolution (last-write-wins, intelligent merge)
  - Debouncing (batching rapid syncs)
  - Cross-tab sync listeners

- **validation.test.js**: 20+ test cases covering:
  - UUID validation (Bearer token format)
  - Data schema validation (all 7 categories, foci, check-ins)
  - Sync request validation (required fields, data integrity)
  - Edge cases (invalid timestamps, out-of-range values)

## Manual Testing Checklist

### ✅ Test 1: Enable/Disable Sync

1. **Setup**
   - Open BecomeYou app in browser
   - Navigate to Settings
   - Verify "Cloud Sync (Phase 2)" section is visible

2. **Enable Sync**
   - Toggle "Enable cloud synchronization" ON
   - Should show: "✓ Last synced just now" or "○ Ready to sync"
   - "Sync Now" button should be enabled
   - Check browser console: should log "[SYNC] Sync enabled"

3. **Verify Sync Key Display**
   - Scroll down to "Your Sync Key"
   - Should display a UUID (e.g., `550e8400-e29b-41d4-a716-446655440000`)
   - Key should be unique per browser/device

4. **Disable Sync**
   - Toggle "Enable cloud synchronization" OFF
   - Should show: "○ Sync disabled"
   - "Sync Now" button should be disabled (grayed out)
   - Cloud data should NOT be deleted
   - Check console: "[SYNC] Sync disabled"

### ✅ Test 2: Single-Device Sync

1. **Setup**
   - Enable sync in Settings
   - Go to Dashboard
   - Clear any feedback messages

2. **Add Check-in**
   - Select a focus from dashboard
   - Choose "medium" strength
   - Add optional note
   - Click "Submit Check-in"
   - Should see success feedback

3. **Verify Auto-Push**
   - Check browser console for: "[SYNC] Push successful"
   - Verify "Last synced" timestamp updated in Settings
   - Reload page
   - Check-in should still be visible (persisted in cloud)

4. **Manual Sync**
   - Click "Sync Now" button
   - Button should show "Syncing..." temporarily
   - Should see feedback: "Sync completed"
   - "Last synced" should update

### ✅ Test 3: Multi-Device Sync

1. **Setup**
   - Copy sync key from first device/browser
   - Open BecomeYou in second browser/tab
   - Complete onboarding normally (creates new local data)

2. **Enable Sync on Second Device**
   - Navigate to Settings
   - Enter the SAME sync key from first device... (NOTE: Current implementation doesn't allow manual key entry; skip this step for MVP)
   - Toggle "Enable cloud synchronization" ON

3. **Wait 10 Minutes or Manual Sync**
   - Either wait for automatic 10-minute pull interval
   - OR click "Sync Now" on second device
   - Second device should now show data from first device
   - Verify all categories and check-ins match

4. **Add Check-in on Device 2**
   - Add new check-in on second device
   - Manually sync (or wait 5 minutes)
   - Go back to first device
   - Refresh page or wait 10 minutes
   - New check-in from device 2 should appear

### ✅ Test 4: Cross-Tab Synchronization

1. **Setup**
   - Open BecomeYou in two tabs in the same browser
   - Enable sync in both tabs
   - Both tabs should have same sync key

2. **Add Check-in in Tab A**
   - Go to Dashboard in Tab A
   - Add a check-in
   - Sync should auto-push within 5 seconds

3. **Verify Tab B Updates**
   - Tab B should automatically refresh
   - New check-in should appear WITHOUT page reload
   - Check browser console: "[SYNC] Data changed in another tab"

4. **Reverse: Add Check-in in Tab B**
   - Go to Dashboard in Tab B
   - Add different check-in
   - Tab A should update automatically

### ✅ Test 5: Offline Mode

1. **Setup**
   - Enable sync in Settings
   - Navigate to Dashboard

2. **Go Offline**
   - Open DevTools (F12)
   - Network tab → Offline
   - Browser should show offline indicator

3. **Add Check-in While Offline**
   - Add a check-in
   - Should succeed (saved to localStorage)
   - Should see warning: "Offline - local changes only"
   - Sync should NOT be attempted

4. **Go Back Online**
   - Network tab → set back to online
   - App should automatically sync
   - Should see feedback: "Sync completed"
   - Check-in should appear in cloud

5. **Verify Data Integrity**
   - Disable sync
   - Clear localStorage manually
   - Re-enable sync
   - All check-ins should appear (restored from cloud)

### ✅ Test 6: Conflict Resolution

1. **Setup**
   - Device A: Enable sync, add 5 check-ins
   - Device B: Disable sync
   - Both devices have DIFFERENT check-in histories

2. **Create Conflict**
   - Device B: Add check-in (time: 12:05)
   - Device A: Add different check-in (time: 12:10)
   - Device B: Enable sync
   - Immediately push check-in
   - Device A: Immediately push its check-in

3. **Observe Conflict Handling**
   - One device should receive 409 Conflict response
   - Merged data should contain check-ins from BOTH devices
   - No data should be lost
   - Both check-ins should appear after merge

4. **Verify Merged State**
   - Disable sync on Device A
   - Disable sync on Device B
   - Both should have identical check-ins
   - All check-ins from both devices preserved

### ✅ Test 7: Network Failure & Retry

1. **Setup**
   - Enable sync in Settings
   - Prepare to throttle network

2. **Simulate Network Failure**
   - Open DevTools → Network
   - Throttle to "Slow 3G" or "Offline"
   - Click "Sync Now"
   - Should see retry attempts: "[SYNC] ... retrying in Xms..."
   - After 4 retries (max), should fallback to local

3. **Network Recovery**
   - Return network to Online
   - Click "Sync Now"
   - Should succeed this time
   - Status should show "✓ Last synced just now"

4. **Timeout Handling**
   - Network → set Request timeout to 100ms
   - Add check-in
   - Should timeout after ~10 seconds
   - Should see: "[SYNC] timeout"
   - Local data preserved

### ✅ Test 8: Factory Reset with Sync

1. **Setup**
   - Enable sync
   - Add several check-ins
   - Verify "Last synced" shows recent time

2. **Factory Reset**
   - Settings → "Factory Reset"
   - Confirm dialog
   - App should reload to onboarding

3. **After Reset**
   - Complete onboarding with different foci
   - Verify sync key CHANGED (new UUID)
   - Old cloud data should NOT appear

4. **Restore from Cloud Backup**
   - Create second device with old sync key
   - Enable sync
   - All old data should restore
   - Categories and check-ins match original

### ✅ Test 9: Data Validation

1. **Server-Side Validation**
   - Use curl/Postman to POST invalid data to Cloudflare Workers
   - Missing `data` field → 400 Bad Request
   - Invalid schema → 400 Bad Request
   - Invalid syncKey → 401 Unauthorized
   - Payload > 5MB → 413 Payload Too Large

2. **Client-Side Validation**
   - Corrupted localStorage data
   - App should reject and show error
   - Should NOT crash
   - Should NOT sync corrupted data

### ✅ Test 10: Performance

1. **Typical Sync Time**
   - Add 10 check-ins
   - Measure time from "Sync Now" click to "Last synced" update
   - Should be < 2 seconds

2. **Large Data Payload**
   - Import large JSON file (1000+ check-ins)
   - Sync time should still be < 5 seconds
   - No browser freezing

3. **Debouncing Effectiveness**
   - Add 5 check-ins in rapid succession (< 5 seconds apart)
   - Check console: should only see ONE "[SYNC] Push successful"
   - Network tab: should show only 1 POST request (not 5)

4. **Memory Leaks**
   - Keep app running for 1 hour
   - Monitor DevTools Memory usage
   - No steady increase (allow garbage collection)
   - Periodic syncs don't cause memory leaks

## Cloudflare Workers Testing

### Deploy to Staging

```bash
# Install wrangler
npm install -g @cloudflare/wrangler

# Configure KV namespace
wrangler kv:namespace create becomeyou_data --preview

# Deploy to staging
wrangler publish --env development

# Deploy to production
wrangler publish --env production
```

### Test Endpoints with Curl

```bash
# POST /sync (push data)
SYNCKEY="550e8400-e29b-41d4-a716-446655440000"
curl -X POST https://becomeyou.workers.dev/sync \
  -H "Authorization: Bearer $SYNCKEY" \
  -H "Content-Type: application/json" \
  -d @data.json

# GET /sync (pull data)
curl -X GET https://becomeyou.workers.dev/sync \
  -H "Authorization: Bearer $SYNCKEY"

# DELETE /sync (opt-out)
curl -X DELETE https://becomeyou.workers.dev/sync \
  -H "Authorization: Bearer $SYNCKEY"
```

### Test Rate Limiting

```bash
# Send 101 requests in rapid succession
for i in {1..101}; do
  curl -X GET https://becomeyou.workers.dev/sync \
    -H "Authorization: Bearer $SYNCKEY" &
done
wait

# 101st request should return 429 Too Many Requests
```

## Integration Tests

### Test Sequence

1. ✅ Unit tests pass (npm test)
2. ✅ Single device sync works
3. ✅ Multi-device sync works
4. ✅ Cross-tab sync works
5. ✅ Offline mode works
6. ✅ Conflict resolution works
7. ✅ Network failure recovery works
8. ✅ Performance benchmarks met
9. ✅ No console errors
10. ✅ No data loss in any scenario

## Browser Compatibility

Test on:
- ✅ Chrome/Chromium (latest)
- ✅ Firefox (latest)
- ✅ Safari (latest)
- ✅ Edge (latest)

## Rollback Plan

If issues discovered:

1. Set `syncManager.syncEnabled = false` in sync.js
2. All users revert to Phase 1 (offline-only)
3. Cloud data preserved (not deleted)
4. Users can re-enable sync once issues fixed

## Success Criteria

All of the following must be true:

- ✅ Phase 1 (offline) works identically when sync disabled
- ✅ Sync enabled: data appears on second device within 10 minutes
- ✅ Cross-tab sync: updates visible without page reload
- ✅ Offline resilience: app fully functional without network
- ✅ Conflict handling: no data loss, intelligent merge works
- ✅ Performance: typical sync < 2 seconds
- ✅ No crashes in any scenario
- ✅ Console clean (no errors, only expected logs)
- ✅ All unit tests passing
- ✅ Manual testing checklist completed
