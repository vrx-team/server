import { Router } from 'express';
import { VRChatLaunchManager } from '../launch-manager.js';

export const vrchatLaunchRouter = Router();

// Get all launch apps
vrchatLaunchRouter.get('/apps', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const launchManager = new VRChatLaunchManager(storage);

    const apps = await launchManager.getLaunchApps();

    res.json({
      success: true,
      data: apps,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Add launch app
vrchatLaunchRouter.post('/apps', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const launchManager = new VRChatLaunchManager(storage);

    const { id, name, path, arguments: args, enabled, launchOnVRStart, launchOnDesktopStart, killOnExit } = req.body;

    if (!id || !name || !path) {
      return res.status(400).json({
        success: false,
        error: 'id, name, and path are required',
      });
    }

    const appId = await launchManager.addLaunchApp({
      id,
      name,
      path,
      arguments: args,
      enabled: enabled !== false,
      launchOnVRStart,
      launchOnDesktopStart,
      killOnExit,
    });

    res.status(201).json({
      success: true,
      id: appId,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Launch specific app
vrchatLaunchRouter.post('/apps/:appId/launch', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const launchManager = new VRChatLaunchManager(storage);

    const pid = await launchManager.launchApp(req.params.appId);

    if (pid === null) {
      return res.status(400).json({
        success: false,
        error: 'Failed to launch app',
      });
    }

    res.json({
      success: true,
      pid,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Delete launch app
vrchatLaunchRouter.delete('/apps/:appId', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const launchManager = new VRChatLaunchManager(storage);

    await launchManager.deleteLaunchApp(req.params.appId);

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
