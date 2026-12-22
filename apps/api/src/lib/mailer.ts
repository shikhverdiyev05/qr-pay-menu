import { createTransport, type Transporter } from 'nodemailer';
import { env, isProduction } from '../config/env';
import { logger } from './logger';

export interface Mailer {
  /** Returns at once: the mail goes out in the background, so the reply does not reveal anything. */
  sendPasswordReset(to: string, link: string): Promise<void>;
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
  transport ??= createTransport(env.SMTP_URL);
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
};
