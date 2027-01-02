import nodemailer from 'nodemailer';

const smtpTimeouts = { connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000, dnsTimeout: 5000 };

/**
 * Sends an email using SMTP transport or logs to console as fallback
 * @param {Object} options - Email options
 * @param {string} options.email - Recipient email
 * @param {string} options.subject - Subject of the email
 * @param {string} options.message - Text message content
 * @param {string} options.html - HTML message content (optional)
 */
export const sendEmail = async (options) => {
  let transporter = null;
  const fromName = process.env.FROM_NAME || 'ChatSphere';
  const fromEmail = process.env.FROM_EMAIL || process.env.EMAIL_USER || 'noreply@chatsphere.com';

  if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    // Configure for Gmail service using user's specific credentials
    transporter = nodemailer.createTransport({
      ...smtpTimeouts,
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  } else if (
    process.env.SMTP_HOST &&
    process.env.SMTP_PORT &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  ) {
    // Configure custom SMTP server
    transporter = nodemailer.createTransport({
      ...smtpTimeouts,
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT),
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  if (transporter) {
    const mailOptions = {
      from: `"${fromName}" <${fromEmail}>`,
      to: options.email,
      subject: options.subject,
      text: options.message,
      html: options.html || options.message,
    };

    await transporter.sendMail(mailOptions);
    console.log(`Email successfully sent to ${options.email}`);
  } else if (process.env.NODE_ENV !== 'production' && process.env.RENDER !== 'true') {
    // Development Fallback: Log to console
    console.log('--------------------------------------------');
    console.log(`[SMTP MOCK EMAIL] To: ${options.email}`);
    console.log(`Subject: ${options.subject}`);
    console.log(`Message: ${options.message}`);
    console.log('--------------------------------------------');
  } else {
    throw new Error('Email delivery is not configured');
  }
};
