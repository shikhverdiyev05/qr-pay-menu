import { isProduction } from '../config/env';
import { logger } from './logger';

export interface Mailer {
  sendPasswordReset(to: string, link: string): Promise<void>;
}

/**
 * Placeholder until an e-mail provider is chosen. The link is a credential, so it is printed
 * only outside production.
 */
export const mailer: Mailer = {
  sendPasswordReset(_to, link) {
    if (isProduction) {
      logger.error('password reset requested, but no e-mail provider is configured');
      return Promise.resolve();
    }
    logger.info(`password reset link: ${link}`);
    return Promise.resolve();
  },
};
