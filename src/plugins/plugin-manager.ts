import { EventEmitter } from 'events';
import { Logger } from '../core/logger.js';
import { StorageManager } from '../storage/storage-manager.js';
import path from 'path';
import fs from 'fs/promises';

export interface PluginPermissions {
  files?: {
    [path: string]: {
      access: 'r' | 'w' | 'rw';
      reason: string;
    };
  };
  network?: {
    [endpoint: string]: {
      methods: string[]; // ['GET', 'POST', 'PUT', 'DELETE', etc.]
      reason: string;
    };
  };
}

export interface Plugin {
  id: string;
  name: string;
  version: string;
  description?: string;
  author?: string;
  permissions: PluginPermissions;
  enabled: boolean;
  main?: string;
  init?: () => Promise<void>;
  shutdown?: () => Promise<void>;
}

export class PluginManager extends EventEmitter {
  private logger = Logger.getInstance();
  private plugins = new Map<string, Plugin>();
  private pluginInstances = new Map<string, any>();
  private pluginsDir: string;

  constructor() {
    super();
    this.pluginsDir = process.env.PLUGINS_DIR || './plugins';
  }

  public async init(storage: StorageManager): Promise<void> {
    this.logger.info('Initializing plugin manager...');

    try {
      await fs.access(this.pluginsDir);
    } catch (error) {
      await fs.mkdir(this.pluginsDir, { recursive: true });
      this.logger.info(`Created plugins directory: ${this.pluginsDir}`);
    }

    // Load plugins from database
    const pluginsFromDb = await storage.get('plugins', {});
    for (const pluginData of pluginsFromDb as any[]) {
      try {
        const plugin: Plugin = {
          id: pluginData.id,
          name: pluginData.name,
          version: pluginData.version,
          permissions: JSON.parse(pluginData.permissions || '{}'),
          enabled: pluginData.enabled === 1 || pluginData.enabled === true,
        };

        this.plugins.set(plugin.id, plugin);

        if (plugin.enabled) {
          await this.loadPlugin(plugin.id);
        }
      } catch (error) {
        this.logger.error(`Failed to load plugin ${pluginData.id}:`, error);
      }
    }

    this.logger.info(`Loaded ${this.plugins.size} plugins`);
  }

  public async shutdown(): Promise<void> {
    this.logger.info('Shutting down plugin manager...');

    for (const [id, instance] of this.pluginInstances) {
      try {
        if (instance.shutdown) {
          await instance.shutdown();
        }
      } catch (error) {
        this.logger.error(`Failed to shutdown plugin ${id}:`, error);
      }
    }

    this.pluginInstances.clear();
    this.logger.info('Plugin manager shut down');
  }

  /**
   * Load and initialize a plugin
   */
  private async loadPlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin not found: ${pluginId}`);
    }

    const pluginPath = path.join(this.pluginsDir, pluginId);

    try {
      // Check if plugin directory exists
      await fs.access(pluginPath);

      // Load plugin module
      const mainFile = plugin.main || 'index.js';
      const modulePath = path.join(pluginPath, mainFile);

      // Dynamic import for ES modules
      const module = await import(modulePath);

      // Get plugin instance
      const instance = module.default || module;

      // Initialize plugin
      if (instance.init) {
        await instance.init();
      }

      this.pluginInstances.set(pluginId, instance);
      this.logger.info(`Plugin loaded: ${plugin.name} v${plugin.version}`);

      this.emit('plugin-loaded', plugin);
    } catch (error) {
      this.logger.error(`Failed to load plugin ${pluginId}:`, error);
      throw error;
    }
  }

  /**
   * Enable a plugin
   */
  public async enablePlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin not found: ${pluginId}`);
    }

    if (plugin.enabled) {
      return;
    }

    plugin.enabled = true;
    await this.loadPlugin(pluginId);

    this.emit('plugin-enabled', plugin);
  }

  /**
   * Disable a plugin
   */
  public async disablePlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin not found: ${pluginId}`);
    }

    if (!plugin.enabled) {
      return;
    }

    const instance = this.pluginInstances.get(pluginId);
    if (instance && instance.shutdown) {
      await instance.shutdown();
    }

    this.pluginInstances.delete(pluginId);
    plugin.enabled = false;

    this.emit('plugin-disabled', plugin);
  }

  /**
   * Check if a plugin has permission for a file
   */
  public checkFilePermission(pluginId: string, filePath: string, mode: 'r' | 'w'): boolean {
    const plugin = this.plugins.get(pluginId);
    if (!plugin || !plugin.permissions.files) {
      return false;
    }

    // Check exact match
    if (plugin.permissions.files[filePath]) {
      const access = plugin.permissions.files[filePath].access;
      return access === 'rw' || access === mode;
    }

    // Check wildcard match
    if (plugin.permissions.files['*']) {
      const access = plugin.permissions.files['*'].access;
      return access === 'rw' || access === mode;
    }

    return false;
  }

  /**
   * Check if a plugin has permission for a network endpoint with specific HTTP method
   */
  public checkNetworkPermission(pluginId: string, endpoint: string, method: string): boolean {
    const plugin = this.plugins.get(pluginId);
    if (!plugin || !plugin.permissions.network) {
      return false;
    }

    // Check if endpoint matches pattern and method is allowed
    for (const [pattern, permission] of Object.entries(plugin.permissions.network)) {
      // Simple wildcard matching - in production use a proper glob library
      const regexPattern = pattern.replace(/\*/g, '.*');
      const regex = new RegExp(`^${regexPattern}$`);

      if (regex.test(endpoint)) {
        return permission.methods.includes(method.toUpperCase());
      }
    }

    return false;
  }

  /**
   * Get all plugins
   */
  public getPlugins(): Plugin[] {
    return Array.from(this.plugins.values());
  }

  /**
   * Get a specific plugin
   */
  public getPlugin(pluginId: string): Plugin | undefined {
    return this.plugins.get(pluginId);
  }
}
