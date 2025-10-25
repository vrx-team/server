import { Logger } from './logger.js';

/**
 * Protocol Link Handler
 * Handles vrcx:// and vrx:// protocol links for deep linking
 */
export class ProtocolHandler {
  private logger = Logger.getInstance();
  private handlers = new Map<string, (params: string[]) => Promise<void>>();

  constructor() {
    this.registerDefaultHandlers();
  }

  /**
   * Register default protocol handlers
   */
  private registerDefaultHandlers(): void {
    // User links: vrx://user/{userId}
    this.register('user', async (params) => {
      const userId = params[0];
      this.logger.info(`Opening user: ${userId}`);
      // Emit event for clients to handle
    });

    // Avatar links: vrx://avatar/{avatarId}
    this.register('avatar', async (params) => {
      const avatarId = params[0];
      this.logger.info(`Opening avatar: ${avatarId}`);
    });

    // World links: vrx://world/{worldId}
    this.register('world', async (params) => {
      const worldId = params[0];
      this.logger.info(`Opening world: ${worldId}`);
    });

    // Instance links: vrx://instance/{location}
    this.register('instance', async (params) => {
      const location = params.join('/');
      this.logger.info(`Opening instance: ${location}`);
    });

    // Import links: vrx://import/friend/{userId1},{userId2},...
    this.register('import', async (params) => {
      const type = params[0]; // friend, avatar, world
      const ids = params[1]?.split(',') || [];
      this.logger.info(`Import ${type}: ${ids.length} items`);
    });

    // Group links: vrx://group/{groupId}
    this.register('group', async (params) => {
      const groupId = params[0];
      this.logger.info(`Opening group: ${groupId}`);
    });
  }

  /**
   * Register a protocol handler
   */
  public register(protocol: string, handler: (params: string[]) => Promise<void>): void {
    this.handlers.set(protocol, handler);
    this.logger.debug(`Registered protocol handler: ${protocol}`);
  }

  /**
   * Handle a protocol URL
   * Formats: vrx://type/param1/param2 or vrcx://type/param1/param2
   */
  public async handle(url: string): Promise<void> {
    try {
      // Parse URL
      const match = url.match(/^(?:vrx|vrcx):\/\/([^\/]+)(?:\/(.+))?$/);
      if (!match) {
        throw new Error(`Invalid protocol URL: ${url}`);
      }

      const [, protocol, paramsStr] = match;
      const params = paramsStr ? paramsStr.split('/') : [];

      // Find and execute handler
      const handler = this.handlers.get(protocol);
      if (!handler) {
        throw new Error(`No handler registered for protocol: ${protocol}`);
      }

      this.logger.info(`Handling protocol: ${protocol}`, params);
      await handler(params);
    } catch (error) {
      this.logger.error(`Failed to handle protocol URL: ${url}`, error);
      throw error;
    }
  }

  /**
   * Generate a protocol link
   */
  public generateLink(protocol: string, ...params: string[]): string {
    return `vrx://${protocol}/${params.join('/')}`;
  }

  /**
   * Generate user link
   */
  public userLink(userId: string): string {
    return this.generateLink('user', userId);
  }

  /**
   * Generate avatar link
   */
  public avatarLink(avatarId: string): string {
    return this.generateLink('avatar', avatarId);
  }

  /**
   * Generate world link
   */
  public worldLink(worldId: string): string {
    return this.generateLink('world', worldId);
  }

  /**
   * Generate instance link
   */
  public instanceLink(location: string): string {
    return this.generateLink('instance', location);
  }

  /**
   * Generate import link
   */
  public importLink(type: 'friend' | 'avatar' | 'world', ...ids: string[]): string {
    return this.generateLink('import', type, ids.join(','));
  }
}

// Singleton instance
export const protocolHandler = new ProtocolHandler();
