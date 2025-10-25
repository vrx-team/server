import { Router } from 'express';

export const avatarsRouter = Router();

avatarsRouter.get('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const avatars = await storage.get('avatars', {});
    res.json({ success: true, data: avatars });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

avatarsRouter.get('/:id', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const avatar = await storage.getOne('avatars', { id: req.params.id });
    if (!avatar) {
      return res.status(404).json({ success: false, error: 'Avatar not found' });
    }
    res.json({ success: true, data: avatar });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});
