import { Router } from 'express';

export const accountsRouter = Router();

// Get all accounts
accountsRouter.get('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const accounts = await storage.get('accounts', {});
    res.json({ success: true, data: accounts });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Get active accounts
accountsRouter.get('/active', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const accounts = await storage.get('accounts', { is_active: 1 });
    res.json({ success: true, data: accounts });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Add new account
accountsRouter.post('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const id = await storage.insert('accounts', {
      ...req.body,
      is_active: req.body.is_active ? 1 : 0,
      metadata: JSON.stringify(req.body.metadata || {}),
    });
    res.status(201).json({ success: true, id });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Update account
accountsRouter.put('/:id', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const updated = await storage.update(
      'accounts',
      { id: req.params.id },
      {
        ...req.body,
        is_active: req.body.is_active ? 1 : 0,
        metadata: req.body.metadata ? JSON.stringify(req.body.metadata) : undefined,
      }
    );

    if (updated === 0) {
      return res.status(404).json({ success: false, error: 'Account not found' });
    }

    res.json({ success: true, updated });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Toggle account active status
accountsRouter.put('/:id/toggle', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const account = await storage.getOne('accounts', { id: req.params.id });

    if (!account) {
      return res.status(404).json({ success: false, error: 'Account not found' });
    }

    const newStatus = (account as any).is_active ? 0 : 1;
    await storage.update('accounts', { id: req.params.id }, { is_active: newStatus });

    res.json({ success: true, active: newStatus === 1 });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Delete account
accountsRouter.delete('/:id', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const deleted = await storage.delete('accounts', { id: req.params.id });

    if (deleted === 0) {
      return res.status(404).json({ success: false, error: 'Account not found' });
    }

    res.json({ success: true, deleted });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Get merged friends from all active accounts
accountsRouter.get('/merge/friends', async (req, res) => {
  try {
    const storage = (req as any).storage;

    // Get all active accounts
    const accounts = await storage.get('accounts', { is_active: 1 });
    const friendsMap = new Map();

    // Merge friends from all accounts
    for (const account of accounts as any[]) {
      const friends = await storage.query(
        'SELECT f.*, u.* FROM friendships f JOIN users u ON f.user_id = u.id WHERE f.account_id = ?',
        [account.id]
      );

      for (const friend of friends as any[]) {
        if (!friendsMap.has(friend.user_id)) {
          friendsMap.set(friend.user_id, {
            ...friend,
            sourceAccounts: [],
          });
        }

        friendsMap.get(friend.user_id).sourceAccounts.push({
          accountId: account.id,
          game: account.game,
          username: account.username,
        });
      }
    }

    res.json({ success: true, data: Array.from(friendsMap.values()) });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});
