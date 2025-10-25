import { Router } from 'express';
import { VRChatNotificationsManager } from '../notifications.js';

export const vrchatNotificationsRouter = Router();

// Get all notifications
vrchatNotificationsRouter.get('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { userId } = req.query;
    
    const notificationManager = new VRChatNotificationsManager(storage);
    const notifications = await notificationManager.getAllNotifications(userId as string);

    res.json({
      success: true,
      data: notifications,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Get unseen notifications
vrchatNotificationsRouter.get('/unseen', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { userId } = req.query;
    
    const notificationManager = new VRChatNotificationsManager(storage);
    const notifications = await notificationManager.getUnseenNotifications(userId as string);

    res.json({
      success: true,
      data: notifications,
      count: notifications.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Mark notification as seen
vrchatNotificationsRouter.put('/:notificationId/seen', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const notificationManager = new VRChatNotificationsManager(storage);
    
    await notificationManager.markAsSeen(req.params.notificationId);

    res.json({
      success: true,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Delete notification
vrchatNotificationsRouter.delete('/:notificationId', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const notificationManager = new VRChatNotificationsManager(storage);
    
    await notificationManager.deleteNotification(req.params.notificationId);

    res.json({
      success: true,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});
