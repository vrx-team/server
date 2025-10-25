import { Router } from 'express';
import { VRChatScreenshotManager } from '../screenshot-metadata.js';

export const vrchatScreenshotsRouter = Router();

// Get all screenshots
vrchatScreenshotsRouter.get('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { limit } = req.query;

    const screenshotManager = new VRChatScreenshotManager(storage);
    const screenshots = await screenshotManager.getAllScreenshots(
      limit ? parseInt(limit as string) : 100
    );

    res.json({
      success: true,
      data: screenshots,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Get screenshots by world
vrchatScreenshotsRouter.get('/world/:worldId', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const screenshotManager = new VRChatScreenshotManager(storage);

    const screenshots = await screenshotManager.getScreenshotsByWorld(req.params.worldId);

    res.json({
      success: true,
      data: screenshots,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Add screenshot metadata
vrchatScreenshotsRouter.post('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const screenshotManager = new VRChatScreenshotManager(storage);

    const { filePath, worldId, worldName, authorId, authorName, players, width, height, fileSize } = req.body;

    if (!filePath) {
      return res.status(400).json({
        success: false,
        error: 'filePath is required',
      });
    }

    const id = await screenshotManager.addScreenshot({
      filePath,
      worldId,
      worldName,
      authorId,
      authorName,
      players,
      timestamp: new Date(),
      width,
      height,
      fileSize,
    });

    res.status(201).json({
      success: true,
      id,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Delete screenshot
vrchatScreenshotsRouter.delete('/:id', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const screenshotManager = new VRChatScreenshotManager(storage);

    await screenshotManager.deleteScreenshot(parseInt(req.params.id));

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
