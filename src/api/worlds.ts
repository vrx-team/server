import { Router } from 'express';

export const worldsRouter = Router();

worldsRouter.get('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const worlds = await storage.get('worlds', {});
    res.json({ success: true, data: worlds });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

worldsRouter.get('/:id', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const world = await storage.getOne('worlds', { id: req.params.id });
    if (!world) {
      return res.status(404).json({ success: false, error: 'World not found' });
    }
    res.json({ success: true, data: world });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});
