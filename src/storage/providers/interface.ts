/**
 * Common interface for all storage providers
 */
export interface IStorageProvider {
  /**
   * Connect to the storage backend
   */
  connect(): Promise<void>;

  /**
   * Disconnect from the storage backend
   */
  disconnect(): Promise<void>;

  /**
   * Run migrations/schema updates
   */
  migrate(): Promise<void>;

  /**
   * Get multiple records from a collection/table
   */
  get(collection: string, query: Record<string, unknown>): Promise<unknown[]>;

  /**
   * Get a single record from a collection/table
   */
  getOne(collection: string, query: Record<string, unknown>): Promise<unknown | null>;

  /**
   * Insert a new record
   * @returns The ID of the inserted record
   */
  insert(collection: string, data: Record<string, unknown>): Promise<string | number>;

  /**
   * Update records matching the query
   * @returns Number of affected records
   */
  update(collection: string, query: Record<string, unknown>, data: Record<string, unknown>): Promise<number>;

  /**
   * Delete records matching the query
   * @returns Number of affected records
   */
  delete(collection: string, query: Record<string, unknown>): Promise<number>;

  /**
   * Execute a raw query (for SQL-based providers)
   */
  query(sql: string, params?: unknown[]): Promise<unknown[]>;

  /**
   * Begin a transaction
   */
  beginTransaction(): Promise<void>;

  /**
   * Commit a transaction
   */
  commitTransaction(): Promise<void>;

  /**
   * Rollback a transaction
   */
  rollbackTransaction(): Promise<void>;
}
