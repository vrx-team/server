import { Logger } from './logger.js';

export interface RetryOptions {
  maxRetries?: number;
  baseDelay?: number;
  maxDelay?: number;
  useJitter?: boolean;
  retryableErrors?: string[];
  retryableStatusCodes?: number[];
}

export class APIRetryService {
  private logger = Logger.getInstance();
  private defaultOptions: RetryOptions = {
    maxRetries: 3,
    baseDelay: 1000,
    maxDelay: 10000,
    useJitter: true,
    retryableErrors: [
      'ECONNRESET',
      'ETIMEDOUT',
      'ENOTFOUND',
      'EHOSTUNREACH',
      'ENETUNREACH',
      'ECONNREFUSED',
      'SSL',
      'certificate',
      'timeout',
    ],
    retryableStatusCodes: [408, 429, 500, 502, 503, 504],
  };

  private stats = {
    totalRetries: 0,
    successfulRetries: 0,
    failedRetries: 0,
  };

  /**
   * Check if an error is retryable
   */
  public isRetryable(error: any, options: RetryOptions = {}): boolean {
    const opts = { ...this.defaultOptions, ...options };
    const errorMsg = error?.message || String(error);
    const status = error?.status || error?.response?.status || 0;

    // Check status codes
    if (status && opts.retryableStatusCodes?.includes(status)) {
      return true;
    }

    // Check error messages
    if (opts.retryableErrors) {
      for (const pattern of opts.retryableErrors) {
        if (errorMsg.toLowerCase().includes(pattern.toLowerCase())) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Calculate delay with exponential backoff and optional jitter
   */
  public calculateDelay(attempt: number, options: RetryOptions = {}): number {
    const opts = { ...this.defaultOptions, ...options };
    const baseDelay = opts.baseDelay || 1000;
    const maxDelay = opts.maxDelay || 10000;

    // Exponential backoff: baseDelay * (2 ^ attempt)
    let delay = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);

    // Add jitter to prevent thundering herd
    if (opts.useJitter) {
      const jitter = Math.random() * 0.3 * delay; // ±30% jitter
      delay = delay + jitter - 0.15 * delay;
    }

    return Math.floor(delay);
  }

  /**
   * Wrap an async function with retry logic
   */
  public withRetry<T>(
    fn: () => Promise<T>,
    options: RetryOptions = {},
    fnName: string = 'function'
  ): Promise<T> {
    return this.executeWithRetry(fn, options, fnName);
  }

  /**
   * Execute function with retry logic
   */
  private async executeWithRetry<T>(
    fn: () => Promise<T>,
    options: RetryOptions,
    fnName: string
  ): Promise<T> {
    const opts = { ...this.defaultOptions, ...options };
    const maxRetries = opts.maxRetries || 3;
    let lastError: any;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await fn();

        // Success - log if this was a retry
        if (attempt > 0) {
          this.stats.successfulRetries++;
          this.logger.info(`✓ Retry successful for ${fnName} after ${attempt} attempt(s)`);
        }

        return result;
      } catch (error) {
        lastError = error;

        // Check if we should retry
        const isRetryable = this.isRetryable(error, options);
        const isLastAttempt = attempt >= maxRetries;

        if (!isRetryable || isLastAttempt) {
          if (attempt > 0) {
            this.stats.failedRetries++;
          }
          throw error;
        }

        // Log retry attempt
        this.stats.totalRetries++;
        const delay = this.calculateDelay(attempt, options);
        const errorMsg = (error as any)?.message || String(error);

        this.logger.warn(
          `⟳ Retry attempt ${attempt + 1}/${maxRetries} for ${fnName}: ${errorMsg} - waiting ${delay}ms`
        );

        // Wait before retrying
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    throw lastError;
  }

  /**
   * Get retry statistics
   */
  public getStats() {
    return { ...this.stats };
  }

  /**
   * Reset retry statistics
   */
  public resetStats() {
    this.stats = {
      totalRetries: 0,
      successfulRetries: 0,
      failedRetries: 0,
    };
  }
}

// Singleton instance
export const apiRetry = new APIRetryService();
