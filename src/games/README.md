# VRX - Game Modules

This directory contains game-specific implementations. Each game is a self-contained module.

## 📁 Structure

```
games/
├── game-manager.ts          # Orchestrates all game modules
├── vrchat/                  # VRChat module
│   ├── api/                 # VRChat API routes
│   │   ├── index.ts         # Route aggregator
│   │   ├── auth-routes.ts   # Authentication endpoints
│   │   └── friends-routes.ts # Friends endpoints
│   ├── api.ts               # VRChat API wrapper
│   ├── auth.ts              # Authentication logic
│   ├── cookie-manager.ts    # Cookie management
│   ├── discord-presence.ts  # Discord integration
│   ├── favorites.ts         # Favorites system
│   ├── instance-tracker.ts  # Instance tracking
│   ├── log-watcher.ts       # PC log monitoring
│   ├── log-watcher-android.ts # Android log monitoring
│   ├── process-monitor.ts   # Game process detection
│   └── manager.ts           # VRChat manager
└── chillout/                # ChilloutVR module
    ├── api/                 # ChilloutVR API routes
    │   └── index.ts         # Route aggregator
    ├── api.ts               # ChilloutVR API wrapper
    ├── log-watcher.ts       # CVR log monitoring
    └── manager.ts           # ChilloutVR manager
```

## 🎮 Adding a New Game

To add a new game (e.g., "Resonite"):

### 1. Create Game Module Directory

```bash
mkdir server/src/games/resonite
mkdir server/src/games/resonite/api
```

### 2. Create Manager (`resonite/manager.ts`)

```typescript
import { EventEmitter } from "events";
import { Logger } from "../../core/logger.js";
import { StorageManager } from "../../storage/storage-manager.js";

export class ResoniteManager extends EventEmitter {
  private logger = Logger.getInstance();

  constructor(private storage: StorageManager) {
    super();
  }

  public async init(): Promise<void> {
    this.logger.info("Initializing Resonite manager...");
    // Initialize game-specific features
  }

  public async shutdown(): Promise<void> {
    this.logger.info("Resonite manager shut down");
  }
}
```

### 3. Create API Routes (`resonite/api/index.ts`)

```typescript
import { Router } from "express";

export const resoniteApiRouter = Router();

resoniteApiRouter.get("/", (req, res) => {
  res.json({
    game: "resonite",
    endpoints: {
      // Define game-specific endpoints
    },
  });
});
```

### 4. Register in Game Manager

```typescript
// In server/src/games/game-manager.ts
import { ResoniteManager } from "./resonite/manager.js";

// In constructor
this.resoniteManager = new ResoniteManager(storage);

// In init()
await this.resoniteManager.init();
```

### 5. Register API Routes

```typescript
// In server/src/api/index.ts
import { resoniteApiRouter } from "../games/resonite/api/index.js";

apiRouter.use("/resonite", resoniteApiRouter);
```

### 6. Update API Info

```typescript
games: {
  vrchat: '/api/vrchat',
  chillout: '/api/chillout',
  resonite: '/api/resonite',  // Add new game
}
```

## 🗂️ Module Contents

### Required Files

- `manager.ts` - Main game manager class
- `api/index.ts` - API routes aggregator

### Optional (but recommended)

- `api.ts` - External API wrapper (if game has API)
- `auth.ts` - Authentication logic
- `log-watcher.ts` - Game log monitoring
- `process-monitor.ts` - Game process detection
- `cookie-manager.ts` - Cookie/session management (if needed)

### Game-Specific Features

Each game can have custom features:

- Discord presence
- Favorites system
- Instance tracking
- Protocol handlers
- etc.

## 🎯 Design Principles

1. **Self-Contained** - Each game module is independent
2. **No Cross-Dependencies** - Games don't import from each other
3. **Shared Core** - Use core services (Logger, Storage, i18n)
4. **Pluggable** - Easy to add/remove games
5. **Consistent API** - All games follow same patterns

## 📦 Current Games

### VRChat

- **Status**: ✅ Fully implemented
- **Features**: Auth, Friends, Worlds, Avatars, Logs, OSC, IPC, Discord
- **Platform**: PC (Windows/Linux), Android (Quest)

### ChilloutVR

- **Status**: ⏳ Partial (API + Logs)
- **Features**: Log monitoring, API wrapper
- **Platform**: PC (Windows/Linux)

## 🚀 Benefits of This Structure

✅ **Easy to Add Games** - Just create a new folder  
✅ **Easy to Remove Games** - Delete folder + unregister  
✅ **No Code Pollution** - Game code stays in game folder  
✅ **Clear Organization** - Know exactly where to find things  
✅ **Independent Development** - Work on games separately  
✅ **Pluggable Architecture** - Games are plugins themselves

---

_Game module system - VRX architecture_
