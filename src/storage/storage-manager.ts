import { Logger } from '../core/logger.js';
import { IStorageProvider } from './providers/interface.js';
import { SQLiteProvider } from './providers/sqlite.js';
import { JSONProvider } from './providers/json.js';
import { MySQLProvider } from './providers/mysql.js';
import { MongoDBProvider } from './providers/mongodb.js';

export class StorageManager {
  private provider: IStorageProvider | null = null;
  private logger = Logger.getInstance();

  public async init(): Promise<void> {
    const storageType = process.env.STORAGE_TYPE || 'sqlite';
    this.logger.info(`Initializing storage with type: ${storageType}`);

    switch (storageType.toLowerCase()) {
      case 'sqlite':
        this.provider = new SQLiteProvider();
        break;
      case 'json':
        this.provider = new JSONProvider();
        break;
      case 'mysql':
      case 'mariadb':
        this.provider = new MySQLProvider();
        break;
      case 'mongodb':
        this.provider = new MongoDBProvider();
        break;
      default:
        throw new Error(`Unsupported storage type: ${storageType}`);
    }

    await this.provider.connect();
    await this.provider.migrate();
    this.logger.info('Storage initialized successfully');
  }

  public async close(): Promise<void> {
    if (this.provider) {
      await this.provider.disconnect();
      this.logger.info('Storage connection closed');
    }
  }

  public getProvider(): IStorageProvider {
    if (!this.provider) {
      throw new Error('Storage not initialized');
    }
    return this.provider;
  }

  // Convenience methods that delegate to the provider
  public async get(collection: string, query: Record<string, unknown>): Promise<unknown[]> {
    return this.getProvider().get(collection, query);
  }

  public async getOne(collection: string, query: Record<string, unknown>): Promise<unknown | null> {
    return this.getProvider().getOne(collection, query);
  }

  public async insert(collection: string, data: Record<string, unknown>): Promise<string | number> {
    return this.getProvider().insert(collection, data);
  }

  public async update(collection: string, query: Record<string, unknown>, data: Record<string, unknown>): Promise<number> {
    return this.getProvider().update(collection, query, data);
  }

  public async delete(collection: string, query: Record<string, unknown>): Promise<number> {
    return this.getProvider().delete(collection, query);
  }

  public async query(sql: string, params?: unknown[]): Promise<unknown[]> {
    return this.getProvider().query(sql, params);
  }
}
