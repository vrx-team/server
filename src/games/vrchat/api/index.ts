/**
 * VRChat API Routes
 * All VRChat-specific API endpoints centralized here
 */

import { Router } from 'express';
import { vrchatAuthRouter } from './auth-routes.js';
import { vrchatFriendsRouter } from './friends-routes.js';
import { vrchatModerationRouter } from './moderation-routes.js';
import { vrchatGroupsRouter } from './groups-routes.js';
import { vrchatNotificationsRouter } from './notifications-routes.js';
import { vrchatSearchRouter } from './search-routes.js';
import { vrchatStatisticsRouter } from './statistics-routes.js';
import { vrchatScreenshotsRouter } from './screenshots-routes.js';
import { vrchatLaunchRouter } from './launch-routes.js';

export const vrchatApiRouter = Router();

// Mount VRChat-specific routes
vrchatApiRouter.use('/auth', vrchatAuthRouter);
vrchatApiRouter.use('/friends', vrchatFriendsRouter);
vrchatApiRouter.use('/moderation', vrchatModerationRouter);
vrchatApiRouter.use('/groups', vrchatGroupsRouter);
vrchatApiRouter.use('/notifications', vrchatNotificationsRouter);
vrchatApiRouter.use('/search', vrchatSearchRouter);
vrchatApiRouter.use('/statistics', vrchatStatisticsRouter);
vrchatApiRouter.use('/screenshots', vrchatScreenshotsRouter);
vrchatApiRouter.use('/launch', vrchatLaunchRouter);

// VRChat API info
vrchatApiRouter.get('/', (_req, res) => {
  res.json({
    game: 'vrchat',
    endpoints: {
      auth: '/api/vrchat/auth',
      friends: '/api/vrchat/friends',
      moderation: '/api/vrchat/moderation',
      groups: '/api/vrchat/groups',
      notifications: '/api/vrchat/notifications',
      search: '/api/vrchat/search',
      statistics: '/api/vrchat/statistics',
      screenshots: '/api/vrchat/screenshots',
      launch: '/api/vrchat/launch',
    },
  });
});
