import Database from 'better-sqlite3';
import { IStorageProvider } from './interface.js';
import { Logger } from '../../core/logger.js';
import path from 'path';
import fs from 'fs';

export class SQLiteProvider implements IStorageProvider {
  private db: Database.Database | null = null;
  private logger = Logger.getInstance();
  private inTransaction = false;

  public async connect(): Promise<void> {
    const dbPath = process.env.SQLITE_PATH || './data/vrx.db';
    const dbDir = path.dirname(dbPath);

    // Create data directory if it doesn't exist
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    this.db = new Database(dbPath, { verbose: this.logger.debug.bind(this.logger) });
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');

    this.logger.info(`Connected to SQLite database at ${dbPath}`);
  }

  public async disconnect(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
      this.logger.info('Disconnected from SQLite database');
    }
  }

  public async migrate(): Promise<void> {
    if (!this.db) throw new Error('Database not connected');

    this.logger.info('Running SQLite migrations...');

    // Users table (from VRCX)
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        display_name TEXT,
        bio TEXT,
        status TEXT,
        status_description TEXT,
        avatar_id TEXT,
        avatar_thumbnail_url TEXT,
        user_icon TEXT,
        profile_pic_override TEXT,
        tags TEXT, -- JSON array
        last_platform TEXT,
        is_friend INTEGER DEFAULT 0,
        trust_level TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Friends table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS friendships (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        friend_since DATETIME,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // Worlds table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS worlds (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        author_id TEXT,
        author_name TEXT,
        capacity INTEGER,
        image_url TEXT,
        thumbnail_url TEXT,
        release_status TEXT,
        tags TEXT, -- JSON array
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Avatars table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS avatars (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        author_id TEXT,
        author_name TEXT,
        image_url TEXT,
        thumbnail_url TEXT,
        release_status TEXT,
        tags TEXT, -- JSON array
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Game logs table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS game_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        game TEXT NOT NULL, -- vrchat, chillout
        platform TEXT NOT NULL, -- pc, android, quest
        log_type TEXT NOT NULL, -- location, player_joined, player_left, etc
        data TEXT NOT NULL, -- JSON
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Sessions table (track time in worlds)
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        game TEXT NOT NULL,
        world_id TEXT,
        instance_id TEXT,
        location TEXT,
        joined_at DATETIME,
        left_at DATETIME,
        duration_seconds INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Notifications table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        sender_user_id TEXT,
        sender_id TEXT,
        sender_username TEXT,
        receiver_user_id TEXT,
        message TEXT,
        details TEXT, -- JSON
        image_url TEXT,
        seen INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Settings table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Plugins table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS plugins (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        version TEXT NOT NULL,
        enabled INTEGER DEFAULT 1,
        permissions TEXT, -- JSON
        config TEXT, -- JSON
        installed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Accounts table (for multi-account support)
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        game TEXT NOT NULL,
        username TEXT NOT NULL,
        display_name TEXT,
        auth_token TEXT,
        cookies TEXT,
        is_active INTEGER DEFAULT 1,
        last_login DATETIME,
        metadata TEXT, -- JSON
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Favorites table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS favorites (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL, -- friend, world, avatar
        target_id TEXT NOT NULL, -- user_id, world_id, or avatar_id
        group_name TEXT NOT NULL, -- group_0, group_1, etc
        sort_order INTEGER DEFAULT 0,
        tags TEXT, -- JSON array
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(type, target_id, group_name)
      )
    `);

    // Friend notes/memos table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS friend_notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        note TEXT,
        color TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(user_id)
      )
    `);

    // Friend status tracking (online/offline, location)
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS friend_status (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        status TEXT, -- online, offline, active, busy
        status_description TEXT,
        location TEXT,
        world_id TEXT,
        instance_type TEXT,
        last_seen DATETIME,
        is_online INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(user_id)
      )
    `);

    // VRChat cookies table (for persistent authentication)
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS vrchat_cookies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id TEXT NOT NULL,
        cookies TEXT NOT NULL, -- JSON serialized cookie jar
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(account_id)
      )
    `);

    // Player moderations table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS player_moderations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL, -- block, mute, hideAvatar, showAvatar, interactOff, muteChat
        source_user_id TEXT NOT NULL, -- Who applied moderation
        target_user_id TEXT NOT NULL, -- Who is being moderated
        source_display_name TEXT,
        target_display_name TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(type, source_user_id, target_user_id)
      )
    `);

    // Groups table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        short_code TEXT,
        discriminator TEXT,
        description TEXT,
        icon_url TEXT,
        banner_url TEXT,
        owner_id TEXT,
        member_count INTEGER DEFAULT 0,
        online_member_count INTEGER DEFAULT 0,
        privacy TEXT,
        tags TEXT, -- JSON
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Group members table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS group_members (
        id TEXT PRIMARY KEY,
        group_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role_ids TEXT, -- JSON array
        joined_at DATETIME,
        visibility TEXT,
        is_representing INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(group_id) REFERENCES groups(id) ON DELETE CASCADE,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(group_id, user_id)
      )
    `);

    // Screenshot metadata table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS screenshot_metadata (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        file_path TEXT NOT NULL UNIQUE,
        world_id TEXT,
        world_name TEXT,
        author_id TEXT,
        author_name TEXT,
        players TEXT, -- JSON array of user IDs
        timestamp DATETIME NOT NULL,
        width INTEGER,
        height INTEGER,
        file_size INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Launch apps table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS launch_apps (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        path TEXT NOT NULL,
        arguments TEXT,
        enabled INTEGER DEFAULT 1,
        launch_on_vr_start INTEGER DEFAULT 0,
        launch_on_desktop_start INTEGER DEFAULT 0,
        kill_on_exit INTEGER DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create indexes
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_friendships_user_id ON friendships(user_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_game_logs_game_timestamp ON game_logs(game, timestamp)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_world_id ON sessions(world_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_accounts_game ON accounts(game)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_accounts_is_active ON accounts(is_active)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_favorites_type ON favorites(type)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_favorites_target_id ON favorites(target_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_friend_notes_user_id ON friend_notes(user_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_friend_status_user_id ON friend_status(user_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_friend_status_is_online ON friend_status(is_online)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_vrchat_cookies_account_id ON vrchat_cookies(account_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_player_moderations_source ON player_moderations(source_user_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_player_moderations_target ON player_moderations(target_user_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_groups_owner_id ON groups(owner_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_group_members_group_id ON group_members(group_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_group_members_user_id ON group_members(user_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_screenshot_metadata_world_id ON screenshot_metadata(world_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_screenshot_metadata_timestamp ON screenshot_metadata(timestamp)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_launch_apps_enabled ON launch_apps(enabled)`);

    this.logger.info('SQLite migrations completed');
  }

  public async get(collection: string, query: Record<string, unknown>): Promise<unknown[]> {
    if (!this.db) throw new Error('Database not connected');

    const conditions = Object.keys(query)
      .map((key) => `${key} = ?`)
      .join(' AND ');
    const values = Object.values(query);

    const sql = conditions
      ? `SELECT * FROM ${collection} WHERE ${conditions}`
      : `SELECT * FROM ${collection}`;

    const stmt = this.db.prepare(sql);
    return stmt.all(...values);
  }

  public async getOne(collection: string, query: Record<string, unknown>): Promise<unknown | null> {
    if (!this.db) throw new Error('Database not connected');

    const conditions = Object.keys(query)
      .map((key) => `${key} = ?`)
      .join(' AND ');
    const values = Object.values(query);

    const sql = conditions
      ? `SELECT * FROM ${collection} WHERE ${conditions} LIMIT 1`
      : `SELECT * FROM ${collection} LIMIT 1`;

    const stmt = this.db.prepare(sql);
    return stmt.get(...values) || null;
  }

  public async insert(collection: string, data: Record<string, unknown>): Promise<string | number> {
    if (!this.db) throw new Error('Database not connected');

    const keys = Object.keys(data);
    const values = Object.values(data);
    const placeholders = keys.map(() => '?').join(', ');

    const sql = `INSERT INTO ${collection} (${keys.join(', ')}) VALUES (${placeholders})`;
    const stmt = this.db.prepare(sql);
    const result = stmt.run(...values);

    return result.lastInsertRowid;
  }

  public async update(collection: string, query: Record<string, unknown>, data: Record<string, unknown>): Promise<number> {
    if (!this.db) throw new Error('Database not connected');

    const setClause = Object.keys(data)
      .map((key) => `${key} = ?`)
      .join(', ');
    const whereClause = Object.keys(query)
      .map((key) => `${key} = ?`)
      .join(' AND ');

    const sql = `UPDATE ${collection} SET ${setClause}${whereClause ? ` WHERE ${whereClause}` : ''}`;
    const stmt = this.db.prepare(sql);
    const result = stmt.run(...Object.values(data), ...Object.values(query));

    return result.changes;
  }

  public async delete(collection: string, query: Record<string, unknown>): Promise<number> {
    if (!this.db) throw new Error('Database not connected');

    const whereClause = Object.keys(query)
      .map((key) => `${key} = ?`)
      .join(' AND ');

    const sql = `DELETE FROM ${collection}${whereClause ? ` WHERE ${whereClause}` : ''}`;
    const stmt = this.db.prepare(sql);
    const result = stmt.run(...Object.values(query));

    return result.changes;
  }

  public async query(sql: string, params: unknown[] = []): Promise<unknown[]> {
    if (!this.db) throw new Error('Database not connected');

    const stmt = this.db.prepare(sql);
    return stmt.all(...params);
  }

  public async beginTransaction(): Promise<void> {
    if (!this.db) throw new Error('Database not connected');
    if (this.inTransaction) throw new Error('Transaction already in progress');

    this.db.prepare('BEGIN').run();
    this.inTransaction = true;
  }

  public async commitTransaction(): Promise<void> {
    if (!this.db) throw new Error('Database not connected');
    if (!this.inTransaction) throw new Error('No transaction in progress');

    this.db.prepare('COMMIT').run();
    this.inTransaction = false;
  }

  public async rollbackTransaction(): Promise<void> {
    if (!this.db) throw new Error('Database not connected');
    if (!this.inTransaction) throw new Error('No transaction in progress');

    this.db.prepare('ROLLBACK').run();
    this.inTransaction = false;
  }
}
