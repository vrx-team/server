import { Router } from 'express';

// Core/Generic API routes
import { usersRouter } from './users.js';
import { worldsRouter } from './worlds.js';
import { avatarsRouter } from './avatars.js';
import { settingsRouter } from './settings.js';
import { pluginsRouter } from './plugins.js';
import { importRouter } from './import.js';
import { accountsRouter } from './accounts.js';
import { favoritesRouter } from './favorites.js';
import { friendNotesRouter } from './friend-notes.js';
import { friendStatusRouter } from './friend-status.js';

// Game-specific API modules
import { vrchatApiRouter } from '../games/vrchat/api/index.js';
import { chilloutApiRouter } from '../games/chillout/api/index.js';

export const apiRouter = Router();

// Core API endpoints (game-agnostic)
apiRouter.use('/users', usersRouter);
apiRouter.use('/worlds', worldsRouter);
apiRouter.use('/avatars', avatarsRouter);
apiRouter.use('/settings', settingsRouter);
apiRouter.use('/plugins', pluginsRouter);
apiRouter.use('/import', importRouter);
apiRouter.use('/accounts', accountsRouter);
apiRouter.use('/favorites', favoritesRouter);
apiRouter.use('/friend-notes', friendNotesRouter);
apiRouter.use('/friend-status', friendStatusRouter);

// Game-specific API modules
apiRouter.use('/vrchat', vrchatApiRouter);
apiRouter.use('/chillout', chilloutApiRouter);

// API info
apiRouter.get('/', (_req, res) => {
  res.json({
    name: 'VRX API',
    version: '0.1.0',
    core: {
      users: '/api/users',
      worlds: '/api/worlds',
      avatars: '/api/avatars',
      settings: '/api/settings',
      plugins: '/api/plugins',
      import: '/api/import',
      accounts: '/api/accounts',
      favorites: '/api/favorites',
      friendNotes: '/api/friend-notes',
      friendStatus: '/api/friend-status',
    },
    games: {
      vrchat: '/api/vrchat',
      chillout: '/api/chillout',
    },
  });
});
