import { Router } from 'express';

export const settingsRouter = Router();

settingsRouter.get('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const settings = await storage.get('settings', {});
    const settingsObj = settings.reduce((acc: Record<string, string>, setting: any) => {
      acc[setting.key] = setting.value;
      return acc;
    }, {});
    res.json({ success: true, data: settingsObj });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

settingsRouter.get('/:key', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const setting = await storage.getOne('settings', { key: req.params.key });
    if (!setting) {
      return res.status(404).json({ success: false, error: 'Setting not found' });
    }
    res.json({ success: true, data: setting });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

settingsRouter.put('/:key', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const existing = await storage.getOne('settings', { key: req.params.key });
    if (existing) {
      await storage.update('settings', { key: req.params.key }, { value: req.body.value });
    } else {
      await storage.insert('settings', { key: req.params.key, value: req.body.value });
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

settingsRouter.delete('/:key', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const deleted = await storage.delete('settings', { key: req.params.key });
    if (deleted === 0) {
      return res.status(404).json({ success: false, error: 'Setting not found' });
    }
    res.json({ success: true, deleted });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});
