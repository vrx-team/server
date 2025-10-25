import mysql from 'mysql2/promise';
import { IStorageProvider } from './interface.js';
import { Logger } from '../../core/logger.js';

export class MySQLProvider implements IStorageProvider {
  private connection: mysql.Connection | null = null;
  private logger = Logger.getInstance();

  public async connect(): Promise<void> {
    this.connection = await mysql.createConnection({
      host: process.env.MYSQL_HOST || 'localhost',
      port: parseInt(process.env.MYSQL_PORT || '3306', 10),
      user: process.env.MYSQL_USER || 'vrx',
      password: process.env.MYSQL_PASSWORD || '',
      database: process.env.MYSQL_DATABASE || 'vrx',
    });

    this.logger.info('Connected to MySQL database');
  }

  public async disconnect(): Promise<void> {
    if (this.connection) {
      await this.connection.end();
      this.connection = null;
      this.logger.info('Disconnected from MySQL database');
    }
  }

  public async migrate(): Promise<void> {
    if (!this.connection) throw new Error('Database not connected');

    this.logger.info('Running MySQL migrations...');

    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(255) PRIMARY KEY,
        username VARCHAR(255) NOT NULL,
        display_name VARCHAR(255),
        bio TEXT,
        status VARCHAR(100),
        status_description TEXT,
        avatar_id VARCHAR(255),
        avatar_thumbnail_url TEXT,
        user_icon TEXT,
        profile_pic_override TEXT,
        tags JSON,
        last_platform VARCHAR(50),
        is_friend BOOLEAN DEFAULT FALSE,
        trust_level VARCHAR(50),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_username (username)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS friendships (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        friend_since TIMESTAMP,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_user_id (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS worlds (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        author_id VARCHAR(255),
        author_name VARCHAR(255),
        capacity INT,
        image_url TEXT,
        thumbnail_url TEXT,
        release_status VARCHAR(50),
        tags JSON,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS avatars (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        author_id VARCHAR(255),
        author_name VARCHAR(255),
        image_url TEXT,
        thumbnail_url TEXT,
        release_status VARCHAR(50),
        tags JSON,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS game_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        game VARCHAR(50) NOT NULL,
        platform VARCHAR(50) NOT NULL,
        log_type VARCHAR(100) NOT NULL,
        data JSON NOT NULL,
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_game_timestamp (game, timestamp)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS sessions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        game VARCHAR(50) NOT NULL,
        world_id VARCHAR(255),
        instance_id VARCHAR(255),
        location VARCHAR(500),
        joined_at TIMESTAMP,
        left_at TIMESTAMP,
        duration_seconds INT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_world_id (world_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS notifications (
        id VARCHAR(255) PRIMARY KEY,
        type VARCHAR(100) NOT NULL,
        sender_id VARCHAR(255),
        sender_username VARCHAR(255),
        message TEXT,
        details JSON,
        created_at TIMESTAMP,
        seen BOOLEAN DEFAULT FALSE,
        INDEX idx_created_at (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS settings (
        \`key\` VARCHAR(255) PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS plugins (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        version VARCHAR(50) NOT NULL,
        enabled BOOLEAN DEFAULT TRUE,
        permissions JSON,
        config JSON,
        installed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    this.logger.info('MySQL migrations completed');
  }

  public async get(collection: string, query: Record<string, unknown>): Promise<unknown[]> {
    if (!this.connection) throw new Error('Database not connected');

    const conditions = Object.keys(query).map((key) => `${key} = ?`);
    const values = Object.values(query);

    const sql = conditions.length
      ? `SELECT * FROM ${collection} WHERE ${conditions.join(' AND ')}`
      : `SELECT * FROM ${collection}`;

    const [rows] = await this.connection.execute(sql, values);
    return rows as unknown[];
  }

  public async getOne(collection: string, query: Record<string, unknown>): Promise<unknown | null> {
    if (!this.connection) throw new Error('Database not connected');

    const conditions = Object.keys(query).map((key) => `${key} = ?`);
    const values = Object.values(query);

    const sql = conditions.length
      ? `SELECT * FROM ${collection} WHERE ${conditions.join(' AND ')} LIMIT 1`
      : `SELECT * FROM ${collection} LIMIT 1`;

    const [rows] = await this.connection.execute(sql, values);
    const results = rows as unknown[];
    return results[0] || null;
  }

  public async insert(collection: string, data: Record<string, unknown>): Promise<string | number> {
    if (!this.connection) throw new Error('Database not connected');

    const keys = Object.keys(data);
    const values = Object.values(data);
    const placeholders = keys.map(() => '?').join(', ');

    const sql = `INSERT INTO ${collection} (${keys.join(', ')}) VALUES (${placeholders})`;
    const [result] = await this.connection.execute(sql, values);

    return (result as mysql.ResultSetHeader).insertId;
  }

  public async update(collection: string, query: Record<string, unknown>, data: Record<string, unknown>): Promise<number> {
    if (!this.connection) throw new Error('Database not connected');

    const setClause = Object.keys(data).map((key) => `${key} = ?`);
    const whereClause = Object.keys(query).map((key) => `${key} = ?`);

    const sql = `UPDATE ${collection} SET ${setClause.join(', ')}${whereClause.length ? ` WHERE ${whereClause.join(' AND ')}` : ''}`;
    const [result] = await this.connection.execute(sql, [...Object.values(data), ...Object.values(query)]);

    return (result as mysql.ResultSetHeader).affectedRows;
  }

  public async delete(collection: string, query: Record<string, unknown>): Promise<number> {
    if (!this.connection) throw new Error('Database not connected');

    const whereClause = Object.keys(query).map((key) => `${key} = ?`);

    const sql = `DELETE FROM ${collection}${whereClause.length ? ` WHERE ${whereClause.join(' AND ')}` : ''}`;
    const [result] = await this.connection.execute(sql, Object.values(query));

    return (result as mysql.ResultSetHeader).affectedRows;
  }

  public async query(sql: string, params: unknown[] = []): Promise<unknown[]> {
    if (!this.connection) throw new Error('Database not connected');

    const [rows] = await this.connection.execute(sql, params);
    return rows as unknown[];
  }

  public async beginTransaction(): Promise<void> {
    if (!this.connection) throw new Error('Database not connected');
    await this.connection.beginTransaction();
  }

  public async commitTransaction(): Promise<void> {
    if (!this.connection) throw new Error('Database not connected');
    await this.connection.commit();
  }

  public async rollbackTransaction(): Promise<void> {
    if (!this.connection) throw new Error('Database not connected');
    await this.connection.rollback();
  }
}
