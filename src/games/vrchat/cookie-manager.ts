import { CookieJar, Cookie } from 'tough-cookie';
import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';

/**
 * VRChat Cookie Manager
 * Manages cookies like VRCX does - persistent storage with automatic loading/saving
 */
export class VRChatCookieManager {
  private logger = Logger.getInstance();
  private cookieJar: CookieJar;
  private isDirty = false;
  private accountId: string;

  constructor(
    private storage: StorageManager,
    accountId: string
  ) {
    this.accountId = accountId;
    this.cookieJar = new CookieJar();
  }

  /**
   * Load cookies from database for this account
   */
  public async loadCookies(): Promise<void> {
    try {
      const result = await this.storage.getOne('vrchat_cookies', {
        account_id: this.accountId,
      });

      if (result) {
        const cookiesData = (result as any).cookies;
        if (cookiesData) {
          const cookies = JSON.parse(cookiesData);
          this.cookieJar = CookieJar.deserializeSync(cookies);
          this.logger.info(`Loaded ${this.cookieJar.getCookiesSync('https://api.vrchat.cloud').length} cookies for account ${this.accountId}`);
        }
      }
    } catch (error) {
      this.logger.error(`Failed to load cookies: ${(error as Error).message}`);
      this.cookieJar = new CookieJar();
    }
  }

  /**
   * Save cookies to database
   */
  public async saveCookies(): Promise<void> {
    if (!this.isDirty) return;

    try {
      const serialized = JSON.stringify(this.cookieJar.serializeSync());

      const existing = await this.storage.getOne('vrchat_cookies', {
        account_id: this.accountId,
      });

      if (existing) {
        await this.storage.update(
          'vrchat_cookies',
          { account_id: this.accountId },
          { cookies: serialized, updated_at: new Date().toISOString() }
        );
      } else {
        await this.storage.insert('vrchat_cookies', {
          account_id: this.accountId,
          cookies: serialized,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }

      this.isDirty = false;
      this.logger.debug('Cookies saved successfully');
    } catch (error) {
      this.logger.error(`Failed to save cookies: ${(error as Error).message}`);
    }
  }

  /**
   * Get cookie header string for a URL
   */
  public getCookieString(url: string): string {
    try {
      return this.cookieJar.getCookieStringSync(url);
    } catch (error) {
      this.logger.error(`Failed to get cookies for ${url}: ${(error as Error).message}`);
      return '';
    }
  }

  /**
   * Set cookies from response Set-Cookie headers
   */
  public setCookiesFromResponse(url: string, setCookieHeaders: string[]): void {
    if (!setCookieHeaders || setCookieHeaders.length === 0) return;

    try {
      for (const setCookie of setCookieHeaders) {
        this.cookieJar.setCookieSync(setCookie, url);
      }
      this.isDirty = true;
      this.logger.debug(`Set ${setCookieHeaders.length} cookies from response`);
    } catch (error) {
      this.logger.error(`Failed to set cookies: ${(error as Error).message}`);
    }
  }

  /**
   * Clear all cookies
   */
  public async clearCookies(): Promise<void> {
    this.cookieJar = new CookieJar();
    this.isDirty = true;
    await this.saveCookies();
    this.logger.info('Cookies cleared');
  }

  /**
   * Get cookie jar for advanced usage
   */
  public getCookieJar(): CookieJar {
    return this.cookieJar;
  }

  /**
   * Export cookies as JSON (like VRCX GetCookies)
   */
  public exportCookies(): string {
    this.isDirty = true; // Mark as dirty to force save
    return JSON.stringify(this.cookieJar.serializeSync());
  }

  /**
   * Import cookies from JSON (like VRCX SetCookies)
   */
  public importCookies(cookiesJson: string): void {
    try {
      const data = JSON.parse(cookiesJson);
      this.cookieJar = CookieJar.deserializeSync(data);
      this.isDirty = true;
      this.logger.info('Cookies imported successfully');
    } catch (error) {
      this.logger.error(`Failed to import cookies: ${(error as Error).message}`);
    }
  }
}
