import { Logger } from '../../core/logger.js';
import * as crypto from 'crypto';

export interface VRChatAuthCredentials {
  username: string;
  password: string;
  totpSecret?: string;
}

export interface VRChatAuthResult {
  success: boolean;
  userId?: string;
  displayName?: string;
  authCookie?: string;
  twoFactorAuth?: string;
  error?: string;
  requiresTwoFactor?: boolean;
}

/**
 * VRChat Authentication Manager
 * Handles login, 2FA, and session management
 */
export class VRChatAuth {
  private logger = Logger.getInstance();
  private apiBase = 'https://api.vrchat.cloud/api/1';
  private userAgent = 'VRX/0.1.0';

  /**
   * Generate TOTP code from secret
   */
  private generateTOTP(secret: string): string {
    // Remove spaces and convert to uppercase
    const cleanSecret = secret.replace(/\s/g, '').toUpperCase();
    
    // Get current time in 30-second intervals
    const epoch = Math.floor(Date.now() / 1000);
    const timeStep = Math.floor(epoch / 30);
    
    // Convert time step to 8-byte buffer
    const timeBuffer = Buffer.alloc(8);
    timeBuffer.writeBigUInt64BE(BigInt(timeStep));
    
    // Base32 decode the secret
    const key = this.base32Decode(cleanSecret);
    
    // Generate HMAC-SHA1
    const hmac = crypto.createHmac('sha1', key);
    hmac.update(timeBuffer);
    const hash = hmac.digest();
    
    // Dynamic truncation
    const offset = hash[hash.length - 1] & 0x0f;
    const binary =
      ((hash[offset] & 0x7f) << 24) |
      ((hash[offset + 1] & 0xff) << 16) |
      ((hash[offset + 2] & 0xff) << 8) |
      (hash[offset + 3] & 0xff);
    
    // Generate 6-digit code
    const otp = binary % 1000000;
    return otp.toString().padStart(6, '0');
  }

  /**
   * Base32 decode
   */
  private base32Decode(input: string): Buffer {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const output: number[] = [];
    let bits = 0;
    let value = 0;

    for (let i = 0; i < input.length; i++) {
      const idx = alphabet.indexOf(input[i]);
      if (idx === -1) continue;

      value = (value << 5) | idx;
      bits += 5;

      if (bits >= 8) {
        output.push((value >>> (bits - 8)) & 0xff);
        bits -= 8;
      }
    }

    return Buffer.from(output);
  }

  /**
   * Login to VRChat with username and password
   */
  public async login(credentials: VRChatAuthCredentials): Promise<VRChatAuthResult> {
    try {
      this.logger.info(`Attempting VRChat login for user: ${credentials.username}`);

      // Step 1: Initial login
      const auth = Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64');
      
      const response = await fetch(`${this.apiBase}/auth/user`, {
        method: 'GET',
        headers: {
          'User-Agent': this.userAgent,
          'Authorization': `Basic ${auth}`,
        },
      });

      if (!response.ok) {
        if (response.status === 401) {
          return {
            success: false,
            error: 'Invalid username or password',
          };
        }
        throw new Error(`Login failed: ${response.status} ${response.statusText}`);
      }

      const userData = await response.json();
      
      // Collect all cookies from the response
      const cookieHeader = response.headers.get('set-cookie');
      const allCookies = response.headers.getSetCookie();
      const cookies = allCookies.length > 0 ? allCookies.join('; ') : cookieHeader || '';

      // Check if 2FA is required
      if (userData.requiresTwoFactorAuth && userData.requiresTwoFactorAuth.length > 0) {
        this.logger.info('2FA required for login');

        if (!credentials.totpSecret) {
          return {
            success: false,
            requiresTwoFactor: true,
            error: '2FA required but no TOTP secret provided',
          };
        }

        // Generate TOTP code
        const totpCode = this.generateTOTP(credentials.totpSecret);
        this.logger.info(`Generated TOTP code: ${totpCode}`);

        // Step 2: Verify 2FA
        const verify2FAResponse = await fetch(`${this.apiBase}/auth/twofactorauth/totp/verify`, {
          method: 'POST',
          headers: {
            'User-Agent': this.userAgent,
            'Content-Type': 'application/json',
            'Cookie': cookies || '',
          },
          body: JSON.stringify({ code: totpCode }),
        });

        if (!verify2FAResponse.ok) {
          return {
            success: false,
            error: `2FA verification failed: ${verify2FAResponse.status}`,
          };
        }

        const verify2FAData = await verify2FAResponse.json();
        
        // Collect all cookies from 2FA response
        const verify2FACookies = verify2FAResponse.headers.getSetCookie();
        const authCookies = verify2FACookies.length > 0 ? verify2FACookies.join('; ') : verify2FAResponse.headers.get('set-cookie') || '';

        if (!verify2FAData.verified) {
          return {
            success: false,
            error: '2FA code was not accepted',
          };
        }

        // Combine all cookies
        const allCookiesArray = [...cookies.split('; '), ...authCookies.split('; ')].filter(Boolean);
        const finalAuthCookie = [...new Set(allCookiesArray)].join('; ');
        const currentUserResponse = await fetch(`${this.apiBase}/auth/user`, {
          method: 'GET',
          headers: {
            'User-Agent': this.userAgent,
            'Cookie': finalAuthCookie,
          },
        });

        if (!currentUserResponse.ok) {
          this.logger.warn('Could not fetch user data after 2FA, using initial data');
        } else {
          const currentUserData = await currentUserResponse.json();
          this.logger.info(`Successfully logged in as ${currentUserData.displayName} (${currentUserData.id})`);

          return {
            success: true,
            userId: currentUserData.id,
            displayName: currentUserData.displayName,
            authCookie: finalAuthCookie,
            twoFactorAuth: verify2FAData.token,
          };
        }

        this.logger.info(`Successfully logged in as ${userData.displayName} (${userData.id})`);

        return {
          success: true,
          userId: userData.id,
          displayName: userData.displayName,
          authCookie: finalAuthCookie,
          twoFactorAuth: verify2FAData.token,
        };
      }

      // No 2FA required
      this.logger.info(`Successfully logged in as ${userData.displayName} (${userData.id})`);

      return {
        success: true,
        userId: userData.id,
        displayName: userData.displayName,
        authCookie: cookies || '',
      };
    } catch (error) {
      this.logger.error(`VRChat login failed: ${(error as Error).message}`);
      return {
        success: false,
        error: (error as Error).message,
      };
    }
  }

  /**
   * Get current user info with auth cookie
   */
  public async getCurrentUser(authCookie: string): Promise<any> {
    try {
      const response = await fetch(`${this.apiBase}/auth/user`, {
        method: 'GET',
        headers: {
          'User-Agent': this.userAgent,
          'Cookie': authCookie,
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to get current user: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      this.logger.error(`Failed to get current user: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Logout from VRChat
   */
  public async logout(authCookie: string): Promise<void> {
    try {
      await fetch(`${this.apiBase}/logout`, {
        method: 'PUT',
        headers: {
          'User-Agent': this.userAgent,
          'Cookie': authCookie,
        },
      });

      this.logger.info('Successfully logged out from VRChat');
    } catch (error) {
      this.logger.error(`Logout failed: ${(error as Error).message}`);
    }
  }
}
