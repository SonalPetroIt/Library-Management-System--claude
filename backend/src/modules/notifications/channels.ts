import { env } from '../../config/env';
import { logger } from '../../lib/logger';

/**
 * Delivery-channel abstraction (A27). Real SMTP/Twilio adapters can be swapped
 * in via env without touching business code. The default console adapter still
 * persists every notification for the audit trail / reports.
 */
export interface DeliveryResult {
  ok: boolean;
  error?: string;
}

export interface EmailChannel {
  send(to: string, subject: string, body: string): Promise<DeliveryResult>;
}
export interface SmsChannel {
  send(to: string, body: string): Promise<DeliveryResult>;
}

const consoleEmail: EmailChannel = {
  async send(to, subject, body) {
    logger.info({ to, subject, body }, '[EMAIL:console]');
    return { ok: true };
  },
};

const consoleSms: SmsChannel = {
  async send(to, body) {
    logger.info({ to, body }, '[SMS:console]');
    return { ok: true };
  },
};

// SMTP adapter (nodemailer-shaped). Lazily required so nodemailer is optional.
const smtpEmail: EmailChannel = {
  async send(to, subject, body) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const nodemailer = require('nodemailer');
      const transport = nodemailer.createTransport({
        host: env.notifications.smtp.host,
        port: env.notifications.smtp.port,
        auth: env.notifications.smtp.user
          ? { user: env.notifications.smtp.user, pass: env.notifications.smtp.pass }
          : undefined,
      });
      await transport.sendMail({ from: env.notifications.mailFrom, to, subject, text: body });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },
};

export function getEmailChannel(): EmailChannel {
  return env.notifications.adapter === 'smtp' ? smtpEmail : consoleEmail;
}

export function getSmsChannel(): SmsChannel {
  // Twilio adapter would go here; console by default (A27).
  return consoleSms;
}
