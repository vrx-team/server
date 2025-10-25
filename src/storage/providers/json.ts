import { IStorageProvider } from './interface.js';
import { Logger } from '../../core/logger.js';
import fs from 'fs/promises';
import path from 'path';

interface JSONData {
  [collection: string]: Record<string, unknown>[];
}

export class JSONProvider implements IStorageProvider {
  private data: JSONData = {};
  private filePath: string;
  private logger = Logger.getInstance();
  private inTransaction = false;
  private transactionBackup: JSONData | null = null;

  constructor() {
    this.filePath = process.env.JSON_STORAGE_PATH || './data/vrx.json';
  }

  public async connect(): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });

    try {
      const content = await fs.readFile(this.filePath, 'utf-8');
      this.data = JSON.parse(content);
      this.logger.info(`Loaded JSON storage from ${this.filePath}`);
    } catch (error) {
      // File doesn't exist, start with empty data
      this.data = {};
      await this.save();
      this.logger.info(`Created new JSON storage at ${this.filePath}`);
    }
  }

  public async disconnect(): Promise<void> {
    await this.save();
    this.logger.info('JSON storage saved and disconnected');
  }

  public async migrate(): Promise<void> {
    // Initialize collections if they don't exist
    const collections = ['users', 'friendships', 'worlds', 'avatars', 'game_logs', 'sessions', 'notifications', 'settings', 'plugins'];
    for (const collection of collections) {
      if (!this.data[collection]) {
        this.data[collection] = [];
      }
    }
    await this.save();
  }

  private async save(): Promise<void> {
    await fs.writeFile(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8');
  }

  private matchesQuery(item: Record<string, unknown>, query: Record<string, unknown>): boolean {
    return Object.entries(query).every(([key, value]) => item[key] === value);
  }

  public async get(collection: string, query: Record<string, unknown>): Promise<unknown[]> {
    if (!this.data[collection]) {
      this.data[collection] = [];
    }

    if (Object.keys(query).length === 0) {
      return this.data[collection];
    }

    return this.data[collection].filter((item) => this.matchesQuery(item, query));
  }

  public async getOne(collection: string, query: Record<string, unknown>): Promise<unknown | null> {
    const results = await this.get(collection, query);
    return results[0] || null;
  }

  public async insert(collection: string, data: Record<string, unknown>): Promise<string | number> {
    if (!this.data[collection]) {
      this.data[collection] = [];
    }

    const id = data.id || Date.now().toString();
    const newItem = { ...data, id };
    this.data[collection].push(newItem);

    await this.save();
    return id;
  }

  public async update(collection: string, query: Record<string, unknown>, data: Record<string, unknown>): Promise<number> {
    if (!this.data[collection]) {
      return 0;
    }

    let updated = 0;
    for (let i = 0; i < this.data[collection].length; i++) {
      if (this.matchesQuery(this.data[collection][i], query)) {
        this.data[collection][i] = { ...this.data[collection][i], ...data };
        updated++;
      }
    }

    if (updated > 0) {
      await this.save();
    }

    return updated;
  }

  public async delete(collection: string, query: Record<string, unknown>): Promise<number> {
    if (!this.data[collection]) {
      return 0;
    }

    const before = this.data[collection].length;
    this.data[collection] = this.data[collection].filter((item) => !this.matchesQuery(item, query));
    const deleted = before - this.data[collection].length;

    if (deleted > 0) {
      await this.save();
    }

    return deleted;
  }

  public async query(sql: string, params?: unknown[]): Promise<unknown[]> {
    throw new Error('Raw SQL queries are not supported in JSON storage provider');
  }

  public async beginTransaction(): Promise<void> {
    if (this.inTransaction) {
      throw new Error('Transaction already in progress');
    }
    this.transactionBackup = JSON.parse(JSON.stringify(this.data));
    this.inTransaction = true;
  }

  public async commitTransaction(): Promise<void> {
    if (!this.inTransaction) {
      throw new Error('No transaction in progress');
    }
    await this.save();
    this.transactionBackup = null;
    this.inTransaction = false;
  }

  public async rollbackTransaction(): Promise<void> {
    if (!this.inTransaction) {
      throw new Error('No transaction in progress');
    }
    if (this.transactionBackup) {
      this.data = this.transactionBackup;
    }
    this.transactionBackup = null;
    this.inTransaction = false;
  }
}
