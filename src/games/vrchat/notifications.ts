import { EventEmitter } from 'events';
import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';

export type NotificationType =
  | 'friendRequest'
  | 'invite'
  | 'requestInvite'
  | 'inviteResponse'
  | 'requestInviteResponse'
  | 'groupInvite'
  | 'groupJoinRequest'
  | 'groupChange'
  | 'votetokick';

export interface VRChatNotification {
  id: string;
  type: NotificationType;
  senderUserId: string;
  senderUsername?: string;
  receiverUserId?: string;
  message?: string;
  details?: Record<string, unknown>;
  imageUrl?: string;
  created: Date;
  seen?: boolean;
}

/**
 * VRChat Notifications Manager
 * Handles friend requests, invites, etc.
 */
export class VRChatNotificationsManager extends EventEmitter {
  private logger = Logger.getInstance();

  constructor(private storage: StorageManager) {
    super();
  }

  /**
   * Get all notifications
   */
  public async getAllNotifications(userId?: string): Promise<VRChatNotification[]> {
    const query: Record<string, unknown> = {};
    if (userId) {
      query.receiver_user_id = userId;
    }

    const results = await this.storage.get('notifications', query);

    return (results as any[]).map((row) => ({
      id: row.id,
      type: row.type,
      senderUserId: row.sender_user_id,
      senderUsername: row.sender_username,
      receiverUserId: row.receiver_user_id,
      message: row.message,
      details: row.details ? JSON.parse(row.details) : {},
      imageUrl: row.image_url,
      created: new Date(row.created_at),
      seen: row.seen === 1,
    }));
  }

  /**
   * Add notification
   */
  public async addNotification(notification: VRChatNotification): Promise<void> {
    this.logger.info(`Adding notification: ${notification.type} from ${notification.senderUserId}`);

    await this.storage.insert('notifications', {
      id: notification.id,
      type: notification.type,
      sender_user_id: notification.senderUserId,
      sender_username: notification.senderUsername || '',
      receiver_user_id: notification.receiverUserId || '',
      message: notification.message || '',
      details: JSON.stringify(notification.details || {}),
      image_url: notification.imageUrl || '',
      seen: notification.seen ? 1 : 0,
      created_at: notification.created.toISOString(),
    });

    this.emit('notification', notification);
  }

  /**
   * Mark notification as seen
   */
  public async markAsSeen(notificationId: string): Promise<void> {
    await this.storage.update('notifications', { id: notificationId }, { seen: 1 });
  }

  /**
   * Delete notification
   */
  public async deleteNotification(notificationId: string): Promise<void> {
    await this.storage.delete('notifications', { id: notificationId });
  }

  /**
   * Get unseen notifications
   */
  public async getUnseenNotifications(userId?: string): Promise<VRChatNotification[]> {
    const query: Record<string, unknown> = { seen: 0 };
    if (userId) {
      query.receiver_user_id = userId;
    }

    const results = await this.storage.get('notifications', query);

    return (results as any[]).map((row) => ({
      id: row.id,
      type: row.type,
      senderUserId: row.sender_user_id,
      senderUsername: row.sender_username,
      receiverUserId: row.receiver_user_id,
      message: row.message,
      details: row.details ? JSON.parse(row.details) : {},
      imageUrl: row.image_url,
      created: new Date(row.created_at),
      seen: false,
    }));
  }

  /**
   * Get notification count by type
   */
  public async getNotificationCountByType(type?: NotificationType): Promise<number> {
    const query: Record<string, unknown> = type ? { type } : {};
    const results = await this.storage.get('notifications', query);
    return (results as any[]).length;
  }
}
