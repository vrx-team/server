import { Router } from 'express';

export const friendStatusRouter = Router();

// Get status for all friends
friendStatusRouter.get('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const statuses = await storage.get('friend_status', {});
    res.json({ success: true, data: statuses });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Get online friends
friendStatusRouter.get('/online', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const statuses = await storage.get('friend_status', { is_online: 1 });
    res.json({ success: true, data: statuses });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Get status for specific friend
friendStatusRouter.get('/:userId', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const status = await storage.getOne('friend_status', { user_id: req.params.userId });

    if (!status) {
      return res.json({
        success: true,
        data: {
          user_id: req.params.userId,
          status: 'offline',
          is_online: 0,
        },
      });
    }

    res.json({ success: true, data: status });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Update friend status
friendStatusRouter.put('/:userId', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { status, status_description, location, world_id, instance_type, is_online } = req.body;

    const existing = await storage.getOne('friend_status', { user_id: req.params.userId });

    const data = {
      status,
      status_description,
      location,
      world_id,
      instance_type,
      is_online: is_online ? 1 : 0,
      last_seen: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (existing) {
      await storage.update('friend_status', { user_id: req.params.userId }, data);
    } else {
      await storage.insert('friend_status', {
        user_id: req.params.userId,
        ...data,
      });
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});
