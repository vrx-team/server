import { Router } from 'express';

export const usersRouter = Router();

usersRouter.get('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const users = await storage.get('users', {});
    res.json({ success: true, data: users });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

usersRouter.get('/:id', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const user = await storage.getOne('users', { id: req.params.id });
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }
    res.json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

usersRouter.post('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const id = await storage.insert('users', req.body);
    res.status(201).json({ success: true, id });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

usersRouter.put('/:id', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const updated = await storage.update('users', { id: req.params.id }, req.body);
    if (updated === 0) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }
    res.json({ success: true, updated });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

usersRouter.delete('/:id', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const deleted = await storage.delete('users', { id: req.params.id });
    if (deleted === 0) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }
    res.json({ success: true, deleted });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});
