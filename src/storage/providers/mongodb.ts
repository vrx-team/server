import { MongoClient, Db, ObjectId } from 'mongodb';
import { IStorageProvider } from './interface.js';
import { Logger } from '../../core/logger.js';

export class MongoDBProvider implements IStorageProvider {
  private client: MongoClient | null = null;
  private db: Db | null = null;
  private logger = Logger.getInstance();
  private session: any = null;

  public async connect(): Promise<void> {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/vrx';

    this.client = new MongoClient(uri);
    await this.client.connect();
    this.db = this.client.db();

    this.logger.info('Connected to MongoDB database');
  }

  public async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
      this.db = null;
      this.logger.info('Disconnected from MongoDB database');
    }
  }

  public async migrate(): Promise<void> {
    if (!this.db) throw new Error('Database not connected');

    this.logger.info('Running MongoDB migrations...');

    // Create collections if they don't exist
    const collections = await this.db.listCollections().toArray();
    const collectionNames = collections.map((c) => c.name);

    const requiredCollections = ['users', 'friendships', 'worlds', 'avatars', 'game_logs', 'sessions', 'notifications', 'settings', 'plugins'];

    for (const collectionName of requiredCollections) {
      if (!collectionNames.includes(collectionName)) {
        await this.db.createCollection(collectionName);
      }
    }

    // Create indexes
    await this.db.collection('users').createIndex({ username: 1 });
    await this.db.collection('users').createIndex({ id: 1 }, { unique: true });
    await this.db.collection('friendships').createIndex({ user_id: 1 });
    await this.db.collection('game_logs').createIndex({ game: 1, timestamp: -1 });
    await this.db.collection('sessions').createIndex({ world_id: 1 });
    await this.db.collection('notifications').createIndex({ created_at: -1 });

    this.logger.info('MongoDB migrations completed');
  }

  public async get(collection: string, query: Record<string, unknown>): Promise<unknown[]> {
    if (!this.db) throw new Error('Database not connected');

    return this.db.collection(collection).find(query).toArray();
  }

  public async getOne(collection: string, query: Record<string, unknown>): Promise<unknown | null> {
    if (!this.db) throw new Error('Database not connected');

    return this.db.collection(collection).findOne(query);
  }

  public async insert(collection: string, data: Record<string, unknown>): Promise<string | number> {
    if (!this.db) throw new Error('Database not connected');

    const result = await this.db.collection(collection).insertOne(data);
    return result.insertedId.toString();
  }

  public async update(collection: string, query: Record<string, unknown>, data: Record<string, unknown>): Promise<number> {
    if (!this.db) throw new Error('Database not connected');

    const result = await this.db.collection(collection).updateMany(query, { $set: data });
    return result.modifiedCount;
  }

  public async delete(collection: string, query: Record<string, unknown>): Promise<number> {
    if (!this.db) throw new Error('Database not connected');

    const result = await this.db.collection(collection).deleteMany(query);
    return result.deletedCount;
  }

  public async query(sql: string, params?: unknown[]): Promise<unknown[]> {
    throw new Error('Raw SQL queries are not supported in MongoDB storage provider. Use MongoDB aggregation instead.');
  }

  public async beginTransaction(): Promise<void> {
    if (!this.client) throw new Error('Database not connected');
    this.session = this.client.startSession();
    this.session.startTransaction();
  }

  public async commitTransaction(): Promise<void> {
    if (!this.session) throw new Error('No transaction in progress');
    await this.session.commitTransaction();
    await this.session.endSession();
    this.session = null;
  }

  public async rollbackTransaction(): Promise<void> {
    if (!this.session) throw new Error('No transaction in progress');
    await this.session.abortTransaction();
    await this.session.endSession();
    this.session = null;
  }
}
