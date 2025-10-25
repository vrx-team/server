import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';
import { apiRetry } from '../../core/api-retry.js';

export interface VRChatUser {
  id: string;
  username: string;
  displayName: string;
  bio?: string;
  avatarImageUrl?: string;
  userIcon?: string;
  tags?: string[];
  statusDescription?: string;
  state?: string;
  lastPlatform?: string;
}

export class VRChatAPI {
  private logger = Logger.getInstance();
  private apiBase = 'https://api.vrchat.cloud/api/1';
  private authCookie: string | null = null;
  private twoFactorAuth: string | null = null;
  private cookieManager: any = null;

  constructor(private storage: StorageManager) {}

  /**
   * Set cookie manager for authenticated requests
   */
  public setCookieManager(cookieManager: any): void {
    this.cookieManager = cookieManager;
  }

  /**
   * Set authentication cookie
   */
  public setAuth(authCookie: string, twoFactorAuth?: string): void {
    this.authCookie = authCookie;
    if (twoFactorAuth) {
      this.twoFactorAuth = twoFactorAuth;
    }
  }

  /**
   * Make an authenticated request to the VRChat API
   */
  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.apiBase}${endpoint}`;

    const headers: HeadersInit = {
      'User-Agent': 'VRX/0.1.0',
      ...options.headers,
    };

    // Use cookie manager if available
    if (this.cookieManager) {
      const cookies = this.cookieManager.getCookieString(url);
      if (cookies) {
        headers['Cookie'] = cookies;
      }
    } else if (this.authCookie) {
      headers['Cookie'] = this.authCookie;
    }

    if (this.twoFactorAuth) {
      headers['Authorization'] = `Bearer ${this.twoFactorAuth}`;
    }

    this.logger.debug(`VRChat API request: ${endpoint}`);

    const response = await fetch(url, {
      ...options,
      headers,
    });

    // Save cookies if using cookie manager
    if (this.cookieManager && response.headers.has('set-cookie')) {
      const setCookies = response.headers.getSetCookie();
      if (setCookies.length > 0) {
        this.cookieManager.setCookiesFromResponse(url, setCookies);
        await this.cookieManager.saveCookies();
      }
    }

    if (!response.ok) {
      throw new Error(`VRChat API error: ${response.status} ${response.statusText}`);
    }

    return response.json() as Promise<T>;
  }

  /**
   * Get current user info
   */
  public async getCurrentUser(): Promise<VRChatUser> {
    return apiRetry.withRetry(
      () => this.request<VRChatUser>('/auth/user'),
      {},
      'getCurrentUser'
    );
  }

  /**
   * Get user by ID
   */
  public async getUser(userId: string): Promise<VRChatUser> {
    return apiRetry.withRetry(
      () => this.request<VRChatUser>(`/users/${userId}`),
      {},
      'getUser'
    );
  }

  /**
   * Get friends list
   */
  public async getFriends(offset = 0, count = 100): Promise<VRChatUser[]> {
    return apiRetry.withRetry(
      () => this.request<VRChatUser[]>(`/auth/user/friends?offset=${offset}&n=${count}`),
      {},
      'getFriends'
    );
  }

  /**
   * Get world by ID
   */
  public async getWorld(worldId: string): Promise<any> {
    return this.request(`/worlds/${worldId}`);
  }

  /**
   * Get avatar by ID
   */
  public async getAvatar(avatarId: string): Promise<any> {
    return this.request(`/avatars/${avatarId}`);
  }

  /**
   * Search for users
   */
  public async searchUsers(query: string, count = 20): Promise<VRChatUser[]> {
    const encodedQuery = encodeURIComponent(query);
    return this.request<VRChatUser[]>(`/users?search=${encodedQuery}&n=${count}`);
  }

  /**
   * Search for worlds
   */
  public async searchWorlds(query: string, count = 20): Promise<any[]> {
    const encodedQuery = encodeURIComponent(query);
    return this.request<any[]>(`/worlds?search=${encodedQuery}&n=${count}`);
  }

  /**
   * Get notifications
   */
  public async getNotifications(): Promise<any[]> {
    return this.request<any[]>('/auth/user/notifications');
  }
}
