import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';
import { apiRetry } from '../../core/api-retry.js';

export interface ChilloutVRUser {
  id: string;
  username: string;
  displayName?: string;
  bio?: string;
  avatarImageUrl?: string;
  tags?: string[];
}

/**
 * ChilloutVR API Wrapper
 * Based on CVRX implementation
 */
export class ChilloutVRAPI {
  private logger = Logger.getInstance();
  private apiBase = 'https://api.chilloutvr.com/api';
  private authToken: string | null = null;

  constructor(private storage: StorageManager) {}

  /**
   * Set authentication token
   */
  public setAuth(token: string): void {
    this.authToken = token;
  }

  /**
   * Make an authenticated request to ChilloutVR API
   */
  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.apiBase}${endpoint}`;

    const headers: Record<string, string> = {
      'User-Agent': 'VRX/0.1.0',
      ...options.headers as Record<string, string>,
    };

    if (this.authToken) {
      headers['Authorization'] = `Bearer ${this.authToken}`;
    }

    this.logger.debug(`ChilloutVR API request: ${endpoint}`);

    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      throw new Error(`ChilloutVR API error: ${response.status} ${response.statusText}`);
    }

    return response.json() as Promise<T>;
  }

  /**
   * Get current user info
   */
  public async getCurrentUser(): Promise<ChilloutVRUser> {
    return apiRetry.withRetry(
      () => this.request<ChilloutVRUser>('/users/me'),
      {},
      'getCurrentUser'
    );
  }

  /**
   * Get user by ID
   */
  public async getUser(userId: string): Promise<ChilloutVRUser> {
    return apiRetry.withRetry(
      () => this.request<ChilloutVRUser>(`/users/${userId}`),
      {},
      'getUser'
    );
  }

  /**
   * Get friends list
   */
  public async getFriends(): Promise<ChilloutVRUser[]> {
    return apiRetry.withRetry(
      () => this.request<ChilloutVRUser[]>('/users/me/friends'),
      {},
      'getFriends'
    );
  }

  /**
   * Get world by ID
   */
  public async getWorld(worldId: string): Promise<any> {
    return apiRetry.withRetry(
      () => this.request(`/worlds/${worldId}`),
      {},
      'getWorld'
    );
  }

  /**
   * Get avatar by ID
   */
  public async getAvatar(avatarId: string): Promise<any> {
    return apiRetry.withRetry(
      () => this.request(`/avatars/${avatarId}`),
      {},
      'getAvatar'
    );
  }

  /**
   * Search users
   */
  public async searchUsers(query: string): Promise<ChilloutVRUser[]> {
    const encodedQuery = encodeURIComponent(query);
    return apiRetry.withRetry(
      () => this.request<ChilloutVRUser[]>(`/users/search?query=${encodedQuery}`),
      {},
      'searchUsers'
    );
  }

  /**
   * Search worlds
   */
  public async searchWorlds(query: string): Promise<any[]> {
    const encodedQuery = encodeURIComponent(query);
    return apiRetry.withRetry(
      () => this.request<any[]>(`/worlds/search?query=${encodedQuery}`),
      {},
      'searchWorlds'
    );
  }
}
