import { Router } from 'express';

export const favoritesRouter = Router();

// Get all favorites
favoritesRouter.get('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { type, group } = req.query;

    const query: Record<string, unknown> = {};
    if (type) query.type = type;
    if (group) query.group_name = group;

    const favorites = await storage.get('favorites', query);
    res.json({ success: true, data: favorites });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Add favorite
favoritesRouter.post('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { type, target_id, group_name, sort_order, tags } = req.body;

    if (!type || !target_id || !group_name) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    const id = await storage.insert('favorites', {
      type,
      target_id,
      group_name,
      sort_order: sort_order || 0,
      tags: JSON.stringify(tags || []),
    });

    res.status(201).json({ success: true, id });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Delete favorite
favoritesRouter.delete('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { type, target_id, group_name } = req.body;

    const deleted = await storage.delete('favorites', {
      type,
      target_id,
      group_name,
    });

    if (deleted === 0) {
      return res.status(404).json({ success: false, error: 'Favorite not found' });
    }

    res.json({ success: true, deleted });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Get favorite groups for a type
favoritesRouter.get('/groups/:type', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const favorites = await storage.get('favorites', { type: req.params.type });

    const groups = new Set((favorites as any[]).map((f) => f.group_name));
    res.json({ success: true, data: Array.from(groups).sort() });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});
