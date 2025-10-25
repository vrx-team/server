import { Router } from 'express';
import { VRChatStatisticsManager } from '../statistics.js';

export const vrchatStatisticsRouter = Router();

// Get play time statistics
vrchatStatisticsRouter.get('/playtime', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const statsManager = new VRChatStatisticsManager(storage);

    const stats = await statsManager.getPlayTimeStats();

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Get instance activity statistics
vrchatStatisticsRouter.get('/instance-activity', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { limit } = req.query;
    
    const statsManager = new VRChatStatisticsManager(storage);
    const stats = await statsManager.getInstanceActivityStats(
      limit ? parseInt(limit as string) : 50
    );

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Get friend activity statistics
vrchatStatisticsRouter.get('/friend-activity', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { userId, limit } = req.query;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'userId parameter is required',
      });
    }

    const statsManager = new VRChatStatisticsManager(storage);
    const stats = await statsManager.getFriendActivityStats(
      userId as string,
      limit ? parseInt(limit as string) : 50
    );

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Get daily activity chart data
vrchatStatisticsRouter.get('/daily-activity', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { days } = req.query;

    const statsManager = new VRChatStatisticsManager(storage);
    const stats = await statsManager.getDailyActivity(
      days ? parseInt(days as string) : 30
    );

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});
