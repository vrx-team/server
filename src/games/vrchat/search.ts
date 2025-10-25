import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';
import { VRChatAPI } from './api.js';

export interface SearchResult {
  users?: any[];
  worlds?: any[];
  avatars?: any[];
  groups?: any[];
}

/**
 * VRChat Search Manager
 * Handles searching users, worlds, avatars, groups
 */
export class VRChatSearchManager {
  private logger = Logger.getInstance();

  constructor(
    private storage: StorageManager,
    private api: VRChatAPI
  ) {}

  /**
   * Search users
   */
  public async searchUsers(query: string, n = 60): Promise<any[]> {
    this.logger.info(`Searching users: ${query}`);

    // Search in local database first
    const localUsers = await this.storage.get('users', {});
    const filtered = (localUsers as any[]).filter(
      (u) =>
        u.username?.toLowerCase().includes(query.toLowerCase()) ||
        u.display_name?.toLowerCase().includes(query.toLowerCase())
    );

    return filtered.slice(0, n);
  }

  /**
   * Search worlds
   */
  public async searchWorlds(query: string, n = 60): Promise<any[]> {
    this.logger.info(`Searching worlds: ${query}`);

    const localWorlds = await this.storage.get('worlds', {});
    const filtered = (localWorlds as any[]).filter((w) =>
      w.name?.toLowerCase().includes(query.toLowerCase())
    );

    return filtered.slice(0, n);
  }

  /**
   * Search avatars  
   */
  public async searchAvatars(query: string, n = 60): Promise<any[]> {
    this.logger.info(`Searching avatars: ${query}`);

    const localAvatars = await this.storage.get('avatars', {});
    const filtered = (localAvatars as any[]).filter((a) =>
      a.name?.toLowerCase().includes(query.toLowerCase())
    );

    return filtered.slice(0, n);
  }

  /**
   * Search groups
   */
  public async searchGroups(query: string, n = 60): Promise<any[]> {
    this.logger.info(`Searching groups: ${query}`);

    const localGroups = await this.storage.get('groups', {});
    const filtered = (localGroups as any[]).filter(
      (g) =>
        g.name?.toLowerCase().includes(query.toLowerCase()) ||
        g.description?.toLowerCase().includes(query.toLowerCase())
    );

    return filtered.slice(0, n);
  }

  /**
   * Combined search (all types)
   */
  public async search(query: string, n = 20): Promise<SearchResult> {
    const [users, worlds, avatars, groups] = await Promise.all([
      this.searchUsers(query, n),
      this.searchWorlds(query, n),
      this.searchAvatars(query, n),
      this.searchGroups(query, n),
    ]);

    return {
      users,
      worlds,
      avatars,
      groups,
    };
  }
}
