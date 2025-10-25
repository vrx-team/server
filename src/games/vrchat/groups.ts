import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';

export interface Group {
  id: string;
  name: string;
  shortCode?: string;
  discriminator?: string;
  description?: string;
  iconUrl?: string;
  bannerUrl?: string;
  ownerId?: string;
  memberCount?: number;
  onlineMemberCount?: number;
  privacy?: string;
  tags?: string[];
  roles?: GroupRole[];
  myMember?: GroupMember;
}

export interface GroupRole {
  id: string;
  groupId: string;
  name: string;
  description?: string;
  order?: number;
  permissions?: string[];
}

export interface GroupMember {
  id: string;
  groupId: string;
  userId: string;
  roleIds?: string[];
  joinedAt?: Date;
  visibility?: string;
  isRepresenting?: boolean;
}

/**
 * VRChat Groups Manager
 * Based on VRCX groups.js store
 */
export class VRChatGroupsManager {
  private logger = Logger.getInstance();

  constructor(private storage: StorageManager) {}

  /**
   * Get all groups for a user
   */
  public async getUserGroups(userId: string): Promise<Group[]> {
    const members = await this.storage.get('group_members', { user_id: userId });

    const groups: Group[] = [];
    for (const member of members as any[]) {
      const group = await this.storage.getOne('groups', { id: member.group_id });
      if (group) {
        groups.push(this.mapGroupFromDB(group as any, member));
      }
    }

    return groups;
  }

  /**
   * Get group by ID
   */
  public async getGroup(groupId: string): Promise<Group | null> {
    const group = await this.storage.getOne('groups', { id: groupId });
    if (!group) return null;

    return this.mapGroupFromDB(group as any);
  }

  /**
   * Save/update group
   */
  public async saveGroup(group: Group): Promise<void> {
    const existing = await this.storage.getOne('groups', { id: group.id });

    const data = {
      name: group.name,
      short_code: group.shortCode,
      discriminator: group.discriminator,
      description: group.description,
      icon_url: group.iconUrl,
      banner_url: group.bannerUrl,
      owner_id: group.ownerId,
      member_count: group.memberCount || 0,
      online_member_count: group.onlineMemberCount || 0,
      privacy: group.privacy,
      tags: JSON.stringify(group.tags || []),
      updated_at: new Date().toISOString(),
    };

    if (existing) {
      await this.storage.update('groups', { id: group.id }, data);
    } else {
      await this.storage.insert('groups', {
        id: group.id,
        ...data,
      });
    }
  }

  /**
   * Save group member
   */
  public async saveGroupMember(member: GroupMember): Promise<void> {
    const existing = await this.storage.getOne('group_members', {
      group_id: member.groupId,
      user_id: member.userId,
    });

    const data = {
      group_id: member.groupId,
      user_id: member.userId,
      role_ids: JSON.stringify(member.roleIds || []),
      joined_at: member.joinedAt?.toISOString(),
      visibility: member.visibility,
      is_representing: member.isRepresenting ? 1 : 0,
      updated_at: new Date().toISOString(),
    };

    if (existing) {
      await this.storage.update(
        'group_members',
        { group_id: member.groupId, user_id: member.userId },
        data
      );
    } else {
      await this.storage.insert('group_members', {
        id: member.id,
        ...data,
      });
    }
  }

  /**
   * Remove user from group
   */
  public async removeGroupMember(groupId: string, userId: string): Promise<void> {
    await this.storage.delete('group_members', {
      group_id: groupId,
      user_id: userId,
    });

    this.logger.info(`Removed user ${userId} from group ${groupId}`);
  }

  /**
   * Get group members
   */
  public async getGroupMembers(groupId: string): Promise<GroupMember[]> {
    const members = await this.storage.get('group_members', { group_id: groupId });

    return (members as any[]).map((m) => ({
      id: m.id,
      groupId: m.group_id,
      userId: m.user_id,
      roleIds: m.role_ids ? JSON.parse(m.role_ids) : [],
      joinedAt: m.joined_at ? new Date(m.joined_at) : undefined,
      visibility: m.visibility,
      isRepresenting: m.is_representing === 1,
    }));
  }

  /**
   * Check if user is in group
   */
  public async isUserInGroup(groupId: string, userId: string): Promise<boolean> {
    const member = await this.storage.getOne('group_members', {
      group_id: groupId,
      user_id: userId,
    });

    return member !== null;
  }

  private mapGroupFromDB(dbGroup: any, dbMember?: any): Group {
    return {
      id: dbGroup.id,
      name: dbGroup.name,
      shortCode: dbGroup.short_code,
      discriminator: dbGroup.discriminator,
      description: dbGroup.description,
      iconUrl: dbGroup.icon_url,
      bannerUrl: dbGroup.banner_url,
      ownerId: dbGroup.owner_id,
      memberCount: dbGroup.member_count,
      onlineMemberCount: dbGroup.online_member_count,
      privacy: dbGroup.privacy,
      tags: dbGroup.tags ? JSON.parse(dbGroup.tags) : [],
      myMember: dbMember
        ? {
            id: dbMember.id,
            groupId: dbMember.group_id,
            userId: dbMember.user_id,
            roleIds: dbMember.role_ids ? JSON.parse(dbMember.role_ids) : [],
            joinedAt: dbMember.joined_at ? new Date(dbMember.joined_at) : undefined,
            visibility: dbMember.visibility,
            isRepresenting: dbMember.is_representing === 1,
          }
        : undefined,
    };
  }
}
