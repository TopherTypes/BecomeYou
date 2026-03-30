# BecomeYou Data Schema v1.0.0

## Overview

The BecomeYou data schema defines the structure of all user data stored in LocalStorage. This document serves as the contract between the frontend application and the data persistence layer.

**Schema Version**: 1.0.0
**Storage Medium**: LocalStorage (key: `becomeyou_data`)
**Format**: JSON

---

## Root Object Structure

```json
{
  "syncKey": "string (UUID v4, generated on first use)",
  "version": "string (semantic version, e.g., '1.0.0')",
  "createdAt": "string (ISO-8601 timestamp)",
  "lastModified": "string (ISO-8601 timestamp)",
  "categories": [
    {
      "id": "string (kebab-case identifier)",
      "name": "string (display name)",
      "description": "string (optional helper text)",
      "foci": [
        {
          "id": "string (kebab-case identifier)",
          "name": "string (user-defined quality to embody)",
          "weight": "number (0.0-1.0, sum must equal 1.0 per category)",
          "temperature": "number (0-100, integer)",
          "lastUpdated": "string (ISO-8601 timestamp of last check-in)",
          "state": "string ('normal' | 'cold')",
          "coldSince": "string (ISO-8601 timestamp, null if not cold)"
        }
      ],
      "temperature": "number (0-100, integer, weighted average of foci)",
      "lastUpdated": "string (ISO-8601 timestamp)"
    }
  ],
  "checkins": [
    {
      "id": "string (UUID v4, unique per check-in)",
      "timestamp": "string (ISO-8601 timestamp, same day check-ins allowed)",
      "focusId": "string (references the foci.id being checked in)",
      "categoryId": "string (references the category.id for quick lookup)",
      "demonstration": "string ('small' | 'medium' | 'strong')",
      "points": "number (integer, actual points awarded)",
      "note": "string (optional, user-provided context)"
    }
  ]
}
```

---

## Field Definitions

### Root Fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| syncKey | string (UUID v4) | Yes | Unique identifier for this user's data; used for cross-device sync |
| version | string | Yes | Schema version (e.g., "1.0.0") for future migrations |
| createdAt | ISO-8601 | Yes | Timestamp when user data was first created |
| lastModified | ISO-8601 | Yes | Timestamp of last data modification |
| categories | array | Yes | Array of 7 predefined life categories with user-defined foci |
| checkins | array | Yes | Historical record of all user check-ins |

### Category Object

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| id | string | Yes | Kebab-case identifier (e.g., "physical", "mental") |
| name | string | Yes | Display name (e.g., "Physical") |
| description | string | No | Brief explanation of the category |
| foci | array | Yes | 1-5 custom qualities the user wants to embody in this category |
| temperature | number | Yes | Weighted average of all focus temperatures (recalculated on each check-in) |
| lastUpdated | ISO-8601 | Yes | Timestamp of most recent focus update |

### Focus Object

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| id | string | Yes | Kebab-case identifier (e.g., "consistent-gym-habit") |
| name | string | Yes | User-defined quality (e.g., "Consistent gym habit") |
| weight | number | Yes | Proportional weight (0.0-1.0); all foci in a category must sum to 1.0 |
| temperature | number | Yes | Current temperature (0-100, integer) |
| lastUpdated | ISO-8601 | Yes | Timestamp of last check-in for this focus |
| state | string | Yes | 'normal' if temperature ≥ 30, 'cold' if < 30 |
| coldSince | ISO-8601 \| null | Yes | Timestamp when cold state began, null if not cold |

### Check-in Object

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| id | string | Yes | UUID v4, unique identifier for this check-in record |
| timestamp | ISO-8601 | Yes | When the check-in was recorded (date + time) |
| focusId | string | Yes | References the focus being checked in on |
| categoryId | string | Yes | References the parent category (for quick lookup) |
| demonstration | string | Yes | 'small' (minimal effort), 'medium' (moderate effort), 'strong' (significant effort) |
| points | number | Yes | Integer points awarded (respects cold state caps) |
| note | string | No | Optional user note (max 500 characters) |

---

## Default Categories

All users start with these 7 predefined categories. Users define custom foci within each.

```javascript
const DEFAULT_CATEGORIES = [
  {
    id: "physical",
    name: "Physical",
    description: "Health, fitness, body maintenance, rest, and energy"
  },
  {
    id: "mental",
    name: "Mental",
    description: "Learning, focus, intellectual growth, problem-solving"
  },
  {
    id: "creative",
    name: "Creative",
    description: "Making things, artistic expression, craft, innovation"
  },
  {
    id: "professional",
    name: "Professional",
    description: "Career, skill-building, impact, leadership"
  },
  {
    id: "social",
    name: "Social",
    description: "Relationships, connection, community, presence"
  },
  {
    id: "emotional",
    name: "Emotional",
    description: "Self-awareness, emotional regulation, resilience"
  },
  {
    id: "philosophical",
    name: "Philosophical",
    description: "Meaning-making, values alignment, reflection, purpose"
  }
];
```

---

## Temperature System Rules

### Normal State (temperature ≥ 30)

- **Initial temperature**: 50 (set during onboarding for all foci)
- **Daily decay**: -10 points per calendar day since last update
- **Decay calculation**:
  - If `lastUpdated` is today: no decay applied
  - If `lastUpdated` is 1 day ago: -10 applied
  - If `lastUpdated` is N days ago: -(10 * N) applied (clamped to 0)
- **Point allocation** (on successful demonstration):
  - Small: +3 to +6 points (randomized or user-selected within range)
  - Medium: +8 to +12 points
  - Strong: +15 to +20 points
- **Temperature cap**: 100 (maximum, cannot exceed)
- **Temperature floor**: 0 (minimum, cannot go below)
- **Recalculation**: Temperature is recalculated whenever a check-in is added or decay is applied

### Cold State (temperature < 30)

- **Entry trigger**: When any focus temperature drops below 30
- **State change**: `state: "cold"` and `coldSince` is set to current timestamp
- **Modified decay**: -8 points per day (slower decay than normal, encouraging recovery)
- **Modified points cap**: Maximum +10 points per check-in (regardless of demonstration strength)
  - Small: +3 to +6 (no change)
  - Medium: +8 to +10 (capped at 10)
  - Strong: +15 to +20 (capped at 10)
- **Exit trigger**: When temperature rises to 30 or above, `state: "normal"` and `coldSince: null`
- **Visual indicator**: Focus should be visually distinct when cold (grayed out, icy blue tint, etc.)

### Category Temperature Calculation

Category temperature is a **weighted average** of all foci within that category:

```
categoryTemperature = sum(focus.temperature * focus.weight) for all foci in category

Example:
- Focus A: temp=80, weight=0.5
- Focus B: temp=40, weight=0.5
- Category temp = (80 * 0.5) + (40 * 0.5) = 40 + 20 = 60
```

- **Recalculation trigger**: Whenever any focus temperature changes
- **Cascading update**: Category `lastUpdated` is set to the timestamp of the most recent focus update

---

## Data Validation Rules

### Must Validate On Every Write

1. **syncKey**: Must be a valid UUID v4 format (or empty string on init)
2. **version**: Must be semantic version string (e.g., "1.0.0")
3. **timestamps**: All ISO-8601 timestamps must be valid dates
4. **categories**: Must be array with exactly 7 items (predefined categories)
5. **foci per category**: Must have 1-5 foci per category
6. **weights sum**: For each category, sum of all `focus.weight` must equal 1.0 (allow ±0.01 for floating-point precision)
7. **temperatures**: Must be integers in range [0, 100]
8. **states**: Must be 'normal' or 'cold'
9. **demonstration**: Must be 'small', 'medium', or 'strong'
10. **check-in points**: Must be non-negative integer
11. **focus IDs**: Must be kebab-case (lowercase, hyphens only, no spaces)
12. **note length**: Must be ≤ 500 characters
13. **no orphaned records**: All check-in `focusId` and `categoryId` must reference existing items
14. **timestamps consistency**: `lastModified` ≥ all `lastUpdated` timestamps

### Error Handling

- **Invalid data on load**: Log error, offer factory reset or repair
- **Corrupted JSON**: Return null, show user notification
- **Missing required fields**: Reject write, log validation failure
- **Schema version mismatch**: Trigger migration logic (for future versions)

---

## Example Data Dump

### New User After Onboarding

```json
{
  "syncKey": "550e8400-e29b-41d4-a716-446655440000",
  "version": "1.0.0",
  "createdAt": "2025-03-30T14:23:45Z",
  "lastModified": "2025-03-30T14:23:45Z",
  "categories": [
    {
      "id": "physical",
      "name": "Physical",
      "description": "Health, fitness, body maintenance, rest, and energy",
      "foci": [
        {
          "id": "consistent-gym-habit",
          "name": "Consistent gym habit",
          "weight": 0.7,
          "temperature": 50,
          "lastUpdated": "2025-03-30T14:23:45Z",
          "state": "normal",
          "coldSince": null
        },
        {
          "id": "morning-run",
          "name": "Morning run",
          "weight": 0.3,
          "temperature": 50,
          "lastUpdated": "2025-03-30T14:23:45Z",
          "state": "normal",
          "coldSince": null
        }
      ],
      "temperature": 50,
      "lastUpdated": "2025-03-30T14:23:45Z"
    }
  ],
  "checkins": []
}
```

### After First Check-in

```json
{
  "checkins": [
    {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "timestamp": "2025-03-30T18:45:00Z",
      "focusId": "consistent-gym-habit",
      "categoryId": "physical",
      "demonstration": "strong",
      "points": 18,
      "note": "90-minute full-body workout, felt great"
    }
  ]
}
```

After this check-in:
- `focus.temperature` becomes 68 (50 + 18)
- `focus.lastUpdated` becomes "2025-03-30T18:45:00Z"
- `category.temperature` recalculates to 63.4 (68 * 0.7 + 50 * 0.3)
- `category.lastUpdated` becomes "2025-03-30T18:45:00Z"

---

## LocalStorage Keys

| Key | Value Type | Purpose |
|-----|-----------|---------|
| `becomeyou_data` | JSON string | Main user data structure |
| `schema_version` | string | Schema version for migrations |

---

## Migration Strategy (Future Versions)

### Schema Version History

- **v1.0.0** (Current): Initial release with 7 categories, temperature system, check-ins
- **v1.1.0** (Planned): Add user-defined categories, milestones, template goals
- **v2.0.0** (Planned): Major refactor with IndexedDB support, advanced analytics

### Migration Process (Not Implemented in v1.0.0)

When schema version changes, the application should:
1. Detect version mismatch on load
2. Run migration script (if defined)
3. Validate migrated data
4. Update schema version in localStorage
5. Notify user of changes

---

## Notes for Implementers

- All timestamps use ISO-8601 format (YYYY-MM-DDTHH:MM:SSZ for UTC)
- Avoid storing user-identifying information beyond syncKey
- LocalStorage has ~5-10MB limit; archive old check-ins if size grows
- Temperature is integer (not float) for deterministic calculations
- Weight validation should allow ±0.01 tolerance for floating-point math
- Focus IDs must be unique within a category, but can repeat across categories
- The `checkins` array grows indefinitely (archive in Phase 2)

---

## Glossary

- **Temperature**: A numerical representation (0-100) of how consistently a user is demonstrating a quality
- **State**: Whether a focus is 'normal' (temperature ≥ 30) or 'cold' (temperature < 30)
- **Focus**: A specific quality or habit the user wants to embody (e.g., "consistent gym habit")
- **Category**: A broad life area (e.g., "Physical", "Creative")
- **Demonstration**: The user's self-reported strength of their action on a focus (small/medium/strong)
- **Cold state**: A reduced-decay, reduced-reward state triggered when temperature drops below 30
- **Tapestry**: Timeline visualization showing temperature progression over time
- **Sync key**: UUID that identifies the user's data across devices
