import { Router } from 'express';

export const pluginsRouter = Router();

pluginsRouter.get('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const plugins = await storage.get('plugins', {});
    res.json({ success: true, data: plugins });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

pluginsRouter.get('/:id', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const plugin = await storage.getOne('plugins', { id: req.params.id });
    if (!plugin) {
      return res.status(404).json({ success: false, error: 'Plugin not found' });
    }
    res.json({ success: true, data: plugin });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

pluginsRouter.post('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const id = await storage.insert('plugins', req.body);
    res.status(201).json({ success: true, id });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

pluginsRouter.put('/:id/enable', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const updated = await storage.update('plugins', { id: req.params.id }, { enabled: true });
    if (updated === 0) {
      return res.status(404).json({ success: false, error: 'Plugin not found' });
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

pluginsRouter.put('/:id/disable', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const updated = await storage.update('plugins', { id: req.params.id }, { enabled: false });
    if (updated === 0) {
      return res.status(404).json({ success: false, error: 'Plugin not found' });
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

pluginsRouter.delete('/:id', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const deleted = await storage.delete('plugins', { id: req.params.id });
    if (deleted === 0) {
      return res.status(404).json({ success: false, error: 'Plugin not found' });
    }
    res.json({ success: true, deleted });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});
