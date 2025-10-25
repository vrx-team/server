import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';

export type FavoriteType = 'friend' | 'world' | 'avatar';

export interface Favorite {
  id?: number;
  type: FavoriteType;
  targetId: string; // user_id, world_id, or avatar_id
  groupName: string; // "group_0", "group_1", etc.
  sortOrder?: number;
  tags?: string[];
  createdAt?: Date;
}

/**
 * VRChat Favorites Manager
 * Handles friend, world, and avatar favorites
 */
export class VRChatFavoritesManager {
  private logger = Logger.getInstance();

  constructor(private storage: StorageManager) {}

  /**
   * Add a favorite
   */
  public async addFavorite(favorite: Favorite): Promise<number> {
    this.logger.info(`Adding ${favorite.type} favorite: ${favorite.targetId} to ${favorite.groupName}`);

    // Check if already favorited
    const existing = await this.storage.getOne('favorites', {
      type: favorite.type,
      target_id: favorite.targetId,
      group_name: favorite.groupName,
    });

    if (existing) {
      return (existing as any).id;
    }

    const id = await this.storage.insert('favorites', {
      type: favorite.type,
      target_id: favorite.targetId,
      group_name: favorite.groupName,
      sort_order: favorite.sortOrder || 0,
      tags: JSON.stringify(favorite.tags || []),
      created_at: new Date().toISOString(),
    });

    this.logger.debug(`Favorite added with ID: ${id}`);
    return id as number;
  }

  /**
   * Remove a favorite
   */
  public async removeFavorite(type: FavoriteType, targetId: string, groupName: string): Promise<void> {
    this.logger.info(`Removing ${type} favorite: ${targetId} from ${groupName}`);

    await this.storage.delete('favorites', {
      type,
      target_id: targetId,
      group_name: groupName,
    });
  }

  /**
   * Get all favorites of a specific type
   */
  public async getFavorites(type: FavoriteType, groupName?: string): Promise<Favorite[]> {
    const query: Record<string, unknown> = { type };
    if (groupName) {
      query.group_name = groupName;
    }

    const results = await this.storage.get('favorites', query);

    return results.map((row: any) => ({
      id: row.id,
      type: row.type,
      targetId: row.target_id,
      groupName: row.group_name,
      sortOrder: row.sort_order,
      tags: row.tags ? JSON.parse(row.tags) : [],
      createdAt: new Date(row.created_at),
    }));
  }

  /**
   * Get all favorite groups for a type
   */
  public async getFavoriteGroups(type: FavoriteType): Promise<string[]> {
    const favorites = await this.getFavorites(type);
    const groups = new Set(favorites.map((f) => f.groupName));
    return Array.from(groups).sort();
  }

  /**
   * Check if an item is favorited
   */
  public async isFavorited(type: FavoriteType, targetId: string): Promise<boolean> {
    const existing = await this.storage.getOne('favorites', {
      type,
      target_id: targetId,
    });

    return existing !== null;
  }

  /**
   * Move a favorite to a different group
   */
  public async moveFavorite(type: FavoriteType, targetId: string, fromGroup: string, toGroup: string): Promise<void> {
    this.logger.info(`Moving ${type} favorite ${targetId} from ${fromGroup} to ${toGroup}`);

    await this.storage.update(
      'favorites',
      {
        type,
        target_id: targetId,
        group_name: fromGroup,
      },
      {
        group_name: toGroup,
      }
    );
  }

  /**
   * Update sort order
   */
  public async updateSortOrder(type: FavoriteType, targetId: string, groupName: string, sortOrder: number): Promise<void> {
    await this.storage.update(
      'favorites',
      {
        type,
        target_id: targetId,
        group_name: groupName,
      },
      {
        sort_order: sortOrder,
      }
    );
  }

  /**
   * Get favorite count by type
   */
  public async getFavoriteCount(type: FavoriteType): Promise<number> {
    const favorites = await this.getFavorites(type);
    return favorites.length;
  }
}
