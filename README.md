# BecomeYou

**Become, Not Just Achieve**

A narrative-driven personal development tool that focuses on **identity-based progression** rather than task completion. Track your journey of becoming the person you want to be through a temperature-based system that rewards consistency and self-awareness.

---

## What is BecomeYou?

BecomeYou helps you move beyond to-do lists and achievement tracking. Instead of ticking off tasks, you **define the qualities and habits you want to embody**, then track daily demonstrations of those qualities.

### Key Principles

- **Identity over Achievement**: Focus on *who you're becoming*, not just *what you're doing*
- **Consistency Rewarded**: Temperature system that builds gradually through regular practice
- **Cold State Recovery**: Automatic adjustments when consistency drops, making it easier to rebuild
- **Visual Journey**: See your progression as a "tapestry" — a timeline of your growth across life areas

---

## Features

### ✨ Core Features

- **7 Life Categories**: Physical, Mental, Creative, Professional, Social, Emotional, Philosophical
- **Personal Foci**: Define 1-5 custom qualities within each category (your own phrasing, your own focus)
- **Temperature System**: 0-100 scale with daily decay and check-in points
  - Regular check-ins = rising temperature
  - Missed days = decay towards 0
  - Cold state (< 30°) = slower decay, reduced points (easier recovery)
- **Daily Check-Ins**: Quick reflection: "Which quality did I demonstrate today? How strong was it?"
- **Tapestry Visualization**: Timeline view showing your temperature progression over weeks and months
- **Local Storage**: All data stored offline in your browser (no account needed for MVP)
- **Sync Key**: UUID for future multi-device synchronization (Phase 2)

### 📊 Temperature System

#### Normal State (temperature ≥ 30)
- **Daily decay**: -10 points/day
- **Point awards**: Small (+3-6), Medium (+8-12), Strong (+15-20)
- **Max temperature**: 100

#### Cold State (temperature < 30)
- **Reduced decay**: -8 points/day (slower, encouraging recovery)
- **Point cap**: +10 max per check-in (makes it easier to rebuild)
- **Visual indicator**: Icy blue styling, appears faded

#### Category Calculation
- Each category's temperature = weighted average of its foci
- You define weights during onboarding (must sum to 100% per category)

---

## Getting Started

### Installation

No build tools, no installation process. BecomeYou is a pure HTML/CSS/JavaScript application.

1. **Clone the repository**:
   ```bash
   git clone https://github.com/tophertypes/becomeyou.git
   cd BecomeYou
   ```

2. **Open in browser**:
   - **Local**: Open `index.html` directly in your web browser
   - **GitHub Pages**: Push to `gh-pages` branch (or configure in repo settings)

That's it! Your data is stored locally in your browser's localStorage.

### First-Time Setup

1. **Launch the app** - You'll see the onboarding flow
2. **Define your foci** - For each of the 7 categories, write 1-5 qualities you want to embody
3. **Allocate weights** - Assign importance to each focus (total = 100% per category)
4. **Get your sync key** - Save this UUID for multi-device access (Phase 2)
5. **Start checking in** - Daily: select a focus and rate your demonstration strength

---

## Usage

### Daily Check-In

1. Open the app and select a focus from your list
2. Rate your demonstration: **Small**, **Medium**, or **Strong**
3. (Optional) Add a note explaining what you did
4. Submit - see your temperature increase and consistency build

You can check in multiple times per day, and you can check in on different foci each day.

### View Your Progress

- **Dashboard**: See current temperatures of all foci at a glance
- **Tapestry**: Visual timeline showing your temperature over the past 52 weeks
  - Each cell = one day
  - Color intensity = temperature (blue for cold, warm colors for hot)
  - Hover for details

### Settings

- **Export Data**: Download your data as JSON (for backup)
- **Sync Key**: Your unique identifier for future cloud sync
- **Factory Reset**: Clear all data and start over

---

## Data & Privacy

### Storage
- **Primary**: Browser localStorage (stays on your device)
- **Backup**: Export to JSON for safekeeping
- **Sync**: Coming in Phase 2 via Cloudflare Workers (opt-in)

### Privacy
- No account required
- No third-party tracking
- All personal data stays on your device
- Your sync key is just a UUID (no personally identifying info)

### Data Schema
See [data-schema.md](./data-schema.md) for complete technical documentation of the JSON structure.

---

## Architecture

### File Structure

```
/BecomeYou
  ├── index.html           # Main entry point (single-page app)
  ├── styles.css           # Mobile-first responsive styling
  ├── app.js               # Main application controller
  ├── data-manager.js      # LocalStorage interface + CRUD
  ├── temperature-engine.js # Pure calculation functions
  ├── tapestry-view.js     # Visualization rendering
  ├── sync.js              # Sync placeholder (Phase 2)
  ├── data-schema.md       # Data structure documentation
  ├── README.md            # This file
  └── .gitignore           # Git ignore rules
```

### Module Responsibilities

| Module | Purpose |
|--------|---------|
| **app.js** | Orchestration: UI routing, event handling, state management |
| **data-manager.js** | Data persistence: LocalStorage CRUD, schema validation |
| **temperature-engine.js** | Calculations: decay, points, state transitions, color mapping |
| **tapestry-view.js** | Visualization: SVG rendering of timeline |
| **sync.js** | (Phase 2) Cloud synchronization via Cloudflare Workers |

### Technology Stack

- **Frontend**: HTML5, CSS3, vanilla JavaScript (ES6+)
- **Storage**: Browser localStorage
- **No dependencies**: Zero npm packages, no build tools needed
- **Responsive**: Mobile-first design, works on all screen sizes
- **Browser Support**: Modern browsers (Chrome, Firefox, Safari, Edge)

---

## Development

### Local Development

1. Clone the repository
2. Open `index.html` in your browser (or use a local web server)
3. Make changes to any `.js` or `.css` file and refresh the browser
4. No build step needed!

### Testing

Manual testing checklist:

- [ ] First-time user flow: Onboarding → dashboard → check-in → tapestry
- [ ] Data persistence: Complete onboarding, refresh page, data still there
- [ ] Check-in flow: Create multiple check-ins, verify temps update
- [ ] Decay: Wait until next day, load app, verify decay applied
- [ ] Cold state: Get a focus below 30°, verify reduced decay + point caps
- [ ] Mobile: Test on iPhone 12 and Pixel 5 emulation (DevTools)
- [ ] Export: Export data and verify JSON structure

### Code Style

- Simple, readable code over clever abstractions
- Comments for non-obvious logic
- Semantic variable names
- No external dependencies

---

## Roadmap

### Phase 1 (MVP) ✓
- [x] Repository structure and documentation
- [x] Data schema with LocalStorage persistence
- [x] Onboarding flow (define categories, foci, weights)
- [x] Daily check-in UI (select focus, rate demonstration, optional note)
- [x] Temperature calculation engine (decay, points, cold state)
- [x] Basic tapestry visualization
- [x] Settings view (export, sync key)

### Phase 2 (Cloud Sync)
- [ ] Cloudflare Workers backend setup
- [ ] Authentication via sync key
- [ ] Data sync across devices
- [ ] Cross-tab synchronization (storage events)
- [ ] Conflict resolution (prefer latest modification)

### Phase 3 (Advanced Features)
- [ ] Periodic review prompts ("How's your physical wellness going?")
- [ ] Milestones and goals (user-defined checkpoints)
- [ ] Rich tapestry visualization (heatmap view, zoom, filters)
- [ ] Data export to PDF
- [ ] Dark mode
- [ ] Multiple language support
- [ ] Performance: Archive old check-ins to IndexedDB

### Phase 4+ (Future)
- [ ] Mobile native apps (iOS, Android)
- [ ] Collaborative tracking (shared foci with accountability partners)
- [ ] Wellness integrations (Apple Health, Google Fit)
- [ ] Advanced analytics (correlation with other metrics)
- [ ] Community features (share tapestries, discussion)

---

## FAQ

### Do I need an account?
No, not for Phase 1. Everything is stored locally in your browser.

### Is my data safe?
Your data stays on your device in localStorage. It's not sent anywhere. Make regular backups via the "Export Data" button.

### What if I clear my browser cache?
Your data will be deleted. Always export backups! Phase 2 will have cloud backup via sync key.

### Can I use BecomeYou on multiple devices?
Not yet. Phase 2 will add multi-device sync via Cloudflare Workers and your sync key.

### How do I reset everything?
Go to Settings → Factory Reset. This will delete all data and restart onboarding.

### How does the temperature system work?
See [data-schema.md](./data-schema.md) for detailed explanation of decay, cold state, and point allocation.

### Why "temperature" instead of "points" or "streak"?
Temperature better captures the narrative: consistency keeps you warm, neglect leaves you cold. It's about building sustainable practices, not chasing streaks.

---

## Contributing

This is a personal development project. For feedback or feature requests, please open a GitHub issue.

---

## License

MIT License - feel free to fork, modify, and use for your own needs.

---

## Support

### Troubleshooting

**"My data disappeared"**
- Check if you've cleared your browser cache
- Try exporting → importing to recover from localStorage
- Use factory reset to start fresh

**"The app won't load"**
- Ensure all `.js` files are in the same directory as `index.html`
- Check browser console for errors (F12)
- Try a different browser

**"Temperatures aren't updating"**
- Refresh the page to apply daily decay
- Verify check-in form shows the focus name you intended
- Check data export to see if check-in was saved

### Getting Help

- Check [data-schema.md](./data-schema.md) for technical details
- Review inline code comments in `.js` files
- Open a GitHub issue with details about your problem

---

## Changelog

### v1.0.0 (Phase 1 MVP)
- Initial release
- Core temperature system
- Onboarding flow
- Daily check-ins
- Basic tapestry visualization
- LocalStorage persistence
- Export/import functionality

---

## Project Status

🚀 **Phase 1 Complete**: MVP is functional and ready for personal use.

Phase 2 planning in progress. Feedback and feature requests welcome!

---

**Made with 🌱 for anyone becoming who they want to be.**
