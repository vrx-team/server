import { EventEmitter } from 'events';
import { Logger } from './logger.js';
import { StorageManager } from '../storage/storage-manager.js';

export interface GameAccount {
  id: string;
  game: string; // vrchat, chillout
  username: string;
  displayName?: string;
  authToken?: string;
  cookies?: string;
  isActive: boolean;
  lastLogin?: Date;
  metadata?: Record<string, unknown>;
}

export interface MergedListItem {
  sourceAccounts: Array<{
    accountId: string;
    game: string;
    username: string;
  }>;
  data: Record<string, unknown>;
}

/**
 * Multi-Account Manager
 * Manages multiple game accounts logged in simultaneously
 * Merges data from different accounts with source indicators
 */
export class AccountManager extends EventEmitter {
  private logger = Logger.getInstance();
  private accounts = new Map<string, GameAccount>();
  private activeAccounts = new Set<string>();

  constructor(private storage: StorageManager) {
    super();
  }

  public async init(): Promise<void> {
    this.logger.info('Initializing Account Manager...');

    // Load accounts from database
    const accountsFromDb = await this.storage.get('accounts', {});
    for (const accountData of accountsFromDb as any[]) {
      const account: GameAccount = {
        id: accountData.id,
        game: accountData.game,
        username: accountData.username,
        displayName: accountData.display_name,
        authToken: accountData.auth_token,
        cookies: accountData.cookies,
        isActive: accountData.is_active === 1 || accountData.is_active === true,
        lastLogin: accountData.last_login ? new Date(accountData.last_login) : undefined,
        metadata: accountData.metadata ? JSON.parse(accountData.metadata) : {},
      };

      this.accounts.set(account.id, account);
      if (account.isActive) {
        this.activeAccounts.add(account.id);
      }
    }

    this.logger.info(`Loaded ${this.accounts.size} accounts, ${this.activeAccounts.size} active`);
  }

  /**
   * Add a new account
   */
  public async addAccount(account: Omit<GameAccount, 'id'>): Promise<string> {
    const id = `${account.game}_${account.username}_${Date.now()}`;
    const fullAccount: GameAccount = {
      ...account,
      id,
    };

    this.accounts.set(id, fullAccount);

    // Save to database
    await this.storage.insert('accounts', {
      id,
      game: account.game,
      username: account.username,
      display_name: account.displayName,
      auth_token: account.authToken,
      cookies: account.cookies,
      is_active: account.isActive ? 1 : 0,
      last_login: account.lastLogin?.toISOString(),
      metadata: JSON.stringify(account.metadata || {}),
    });

    if (account.isActive) {
      this.activeAccounts.add(id);
    }

    this.logger.info(`Added account: ${account.game}/${account.username}`);
    this.emit('account-added', fullAccount);

    return id;
  }

  /**
   * Remove an account
   */
  public async removeAccount(accountId: string): Promise<void> {
    const account = this.accounts.get(accountId);
    if (!account) {
      throw new Error(`Account not found: ${accountId}`);
    }

    this.accounts.delete(accountId);
    this.activeAccounts.delete(accountId);

    await this.storage.delete('accounts', { id: accountId });

    this.logger.info(`Removed account: ${account.game}/${account.username}`);
    this.emit('account-removed', account);
  }

  /**
   * Set account active/inactive
   */
  public async setAccountActive(accountId: string, active: boolean): Promise<void> {
    const account = this.accounts.get(accountId);
    if (!account) {
      throw new Error(`Account not found: ${accountId}`);
    }

    account.isActive = active;

    if (active) {
      this.activeAccounts.add(accountId);
    } else {
      this.activeAccounts.delete(accountId);
    }

    await this.storage.update('accounts', { id: accountId }, { is_active: active ? 1 : 0 });

    this.logger.info(`Account ${account.username} ${active ? 'activated' : 'deactivated'}`);
    this.emit('account-status-changed', account);
  }

  /**
   * Get all accounts
   */
  public getAccounts(game?: string): GameAccount[] {
    const accounts = Array.from(this.accounts.values());
    if (game) {
      return accounts.filter((a) => a.game === game);
    }
    return accounts;
  }

  /**
   * Get active accounts
   */
  public getActiveAccounts(game?: string): GameAccount[] {
    return this.getAccounts(game).filter((a) => a.isActive);
  }

  /**
   * Get account by ID
   */
  public getAccount(accountId: string): GameAccount | undefined {
    return this.accounts.get(accountId);
  }

  /**
   * Merge friends lists from multiple accounts
   * Returns deduplicated friends with source account indicators
   */
  public async mergeFriends(): Promise<MergedListItem[]> {
    const friendsMap = new Map<string, MergedListItem>();

    // Get friends from all active accounts
    for (const accountId of this.activeAccounts) {
      const account = this.accounts.get(accountId);
      if (!account) continue;

      // Query friends for this account
      const friends = await this.storage.query(
        'SELECT * FROM friendships WHERE account_id = ?',
        [accountId]
      );

      for (const friend of friends as any[]) {
        const userId = friend.user_id;

        if (!friendsMap.has(userId)) {
          friendsMap.set(userId, {
            sourceAccounts: [],
            data: friend,
          });
        }

        const item = friendsMap.get(userId)!;
        item.sourceAccounts.push({
          accountId: account.id,
          game: account.game,
          username: account.username,
        });
      }
    }

    return Array.from(friendsMap.values());
  }

  /**
   * Merge world lists from multiple accounts
   */
  public async mergeWorlds(): Promise<MergedListItem[]> {
    const worldsMap = new Map<string, MergedListItem>();

    for (const accountId of this.activeAccounts) {
      const account = this.accounts.get(accountId);
      if (!account) continue;

      const worlds = await this.storage.query(
        'SELECT * FROM worlds WHERE account_id = ?',
        [accountId]
      );

      for (const world of worlds as any[]) {
        const worldId = world.id;

        if (!worldsMap.has(worldId)) {
          worldsMap.set(worldId, {
            sourceAccounts: [],
            data: world,
          });
        }

        const item = worldsMap.get(worldId)!;
        item.sourceAccounts.push({
          accountId: account.id,
          game: account.game,
          username: account.username,
        });
      }
    }

    return Array.from(worldsMap.values());
  }

  /**
   * Merge avatars from multiple accounts
   */
  public async mergeAvatars(): Promise<MergedListItem[]> {
    const avatarsMap = new Map<string, MergedListItem>();

    for (const accountId of this.activeAccounts) {
      const account = this.accounts.get(accountId);
      if (!account) continue;

      const avatars = await this.storage.query(
        'SELECT * FROM avatars WHERE account_id = ?',
        [accountId]
      );

      for (const avatar of avatars as any[]) {
        const avatarId = avatar.id;

        if (!avatarsMap.has(avatarId)) {
          avatarsMap.set(avatarId, {
            sourceAccounts: [],
            data: avatar,
          });
        }

        const item = avatarsMap.get(avatarId)!;
        item.sourceAccounts.push({
          accountId: account.id,
          game: account.game,
          username: account.username,
        });
      }
    }

    return Array.from(avatarsMap.values());
  }

  /**
   * Get aggregated statistics across all accounts
   */
  public async getAggregatedStats(): Promise<Record<string, any>> {
    const stats: Record<string, any> = {
      totalAccounts: this.accounts.size,
      activeAccounts: this.activeAccounts.size,
      accountsByGame: {} as Record<string, number>,
      totalFriends: 0,
      totalWorlds: 0,
      totalAvatars: 0,
    };

    // Count by game
    for (const account of this.accounts.values()) {
      stats.accountsByGame[account.game] = (stats.accountsByGame[account.game] || 0) + 1;
    }

    // Get merged counts
    const friends = await this.mergeFriends();
    const worlds = await this.mergeWorlds();
    const avatars = await this.mergeAvatars();

    stats.totalFriends = friends.length;
    stats.totalWorlds = worlds.length;
    stats.totalAvatars = avatars.length;

    return stats;
  }
}
