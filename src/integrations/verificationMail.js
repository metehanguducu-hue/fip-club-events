// Loaded only when a user explicitly requests a verification email.
export async function sendVerificationEmail(email, code) {
  const { default: nodemailer } = await import('nodemailer');
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_APP_PASSWORD;
  if (typeof user !== 'string' || !/^[a-z0-9._%+-]+@gmail\.com$/i.test(user) ||
      typeof pass !== 'string' || !/^[a-z]{16}$/.test(pass.replace(/\s/g, ''))) {
    throw new Error('Verification mail is not configured');
  }
  const transport = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true,
    auth: { user, pass: pass.replace(/\s/g, '') }, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
    logger: false, debug: false });
  try {
    const result = await transport.sendMail({ from: { name: 'FIP Club Events', address: user }, to: email,
      subject: 'Verify your university email — Club Events',
      text: `Your Club Events verification code is: ${code}\n\nIt expires in 10 minutes. Enter it in the Club Events account that requested it.\nIf you did not request this email, ignore it. Do not share this code.` });
    if (!result.accepted?.includes(email)) throw new Error('Verification email was not accepted');
  } finally { transport.close(); }
}
