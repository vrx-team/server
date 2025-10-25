import { Router } from 'express';

export const friendNotesRouter = Router();

// Get note for a friend
friendNotesRouter.get('/:userId', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const note = await storage.getOne('friend_notes', { user_id: req.params.userId });

    if (!note) {
      return res.json({ success: true, data: null });
    }

    res.json({ success: true, data: note });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Set/update note for a friend
friendNotesRouter.put('/:userId', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { note, color } = req.body;

    const existing = await storage.getOne('friend_notes', { user_id: req.params.userId });

    if (existing) {
      await storage.update(
        'friend_notes',
        { user_id: req.params.userId },
        { note, color, updated_at: new Date().toISOString() }
      );
    } else {
      await storage.insert('friend_notes', {
        user_id: req.params.userId,
        note,
        color,
      });
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Delete note
friendNotesRouter.delete('/:userId', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const deleted = await storage.delete('friend_notes', { user_id: req.params.userId });

    res.json({ success: true, deleted });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});
