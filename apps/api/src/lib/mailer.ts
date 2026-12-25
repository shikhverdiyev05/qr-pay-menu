import { createTransport, type Transporter } from 'nodemailer';
import { env, isProduction } from '../config/env';
import { logger } from './logger';

export interface Mailer {
  /** Returns at once: the mail goes out in the background, so the reply does not reveal anything. */
  sendPasswordReset(to: string, link: string): Promise<void>;
  /** Whether an e-mail service is configured. */
  isReady(): boolean;
  /** Waits for the mail server, and fails when it does not take the mail. */
  sendReport(mail: ReportMail): Promise<void>;
}

export interface ReportMail {
  to: string[];
  subject: string;
  text: string;
  html: string;
}

interface Mail {
  to: string;
  subject: string;
  text: string;
}

/** Any SMTP service works (Resend, Brevo, Mailgun, SES...): only SMTP_URL and MAIL_FROM change. */
let transport: Transporter | undefined;
const smtp = (): Transporter | undefined => {
  if (!env.SMTP_URL) return undefined;
  transport ??= createTransport({
    url: env.SMTP_URL,
    // On a port that starts in plain text, the password waits until the connection is encrypted.
    requireTLS: isProduction,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
  return transport;
};

function send(mail: Mail, devNote: string): void {
  const transporter = smtp();
  if (!transporter) {
    // Links in these mails are credentials, so they are printed only outside production.
    if (isProduction) logger.error(`${mail.subject}: no e-mail provider is configured`);
    else logger.info(devNote);
    return;
  }
  transporter
    .sendMail({ from: env.MAIL_FROM, ...mail })
    // The address is personal data: only the fact is logged.
    .then(() => logger.info({ subject: mail.subject }, 'e-mail sent'))
    .catch((err: unknown) => logger.error({ err, subject: mail.subject }, 'e-mail not sent'));
}

export const mailer: Mailer = {
  sendPasswordReset(to, link) {
    send(
      {
        to,
        subject: 'Parolun bərpası / Password reset',
        text: [
          'Parolu yeniləmək üçün linki açın. Link 30 dəqiqə və bir dəfə işləyir.',
          'Open the link to set a new password. It works once, for 30 minutes.',
          '',
          link,
          '',
          'Bu sorğunu siz göndərməmisinizsə, bu məktubu nəzərə almayın.',
          'If you did not ask for this, ignore this e-mail.',
        ].join('\n'),
      },
      `password reset link: ${link}`,
    );
    return Promise.resolve();
  },
  isReady: () => Boolean(env.SMTP_URL),
  async sendReport(mail) {
    const transporter = smtp();
    if (!transporter) throw new Error('No e-mail provider is configured');
    await transporter.sendMail({ from: env.MAIL_FROM, ...mail });
  },
};
