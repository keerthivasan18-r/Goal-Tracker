import nodemailer from 'nodemailer';
import { env } from './env.js';

let transporter: nodemailer.Transporter;

if (env.SMTP_USER && env.SMTP_PASS) {
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: parseInt(env.SMTP_PORT, 10),
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
} else {
  // Fallback to a mock console transporter for easy development
  transporter = nodemailer.createTransport({
    streamConfig: true,
  } as any);

  // Override sendMail to log to console
  const originalSendMail = transporter.sendMail.bind(transporter);
  transporter.sendMail = ((options: any, callback?: any) => {
    console.log('==================================================');
    console.log('📧 MOCK EMAIL DISPATCHED:');
    console.log(`To:      ${options.to}`);
    console.log(`Subject: ${options.subject}`);
    console.log(`Body:\n${options.text || options.html}`);
    console.log('==================================================');
    
    if (callback) {
      callback(null, { messageId: 'mock-id-' + Date.now() });
    }
    return Promise.resolve({ messageId: 'mock-id-' + Date.now() });
  }) as any;
}

export { transporter };
