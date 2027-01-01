import nodemailer from 'nodemailer';

export interface SendOtpEmailParams {
  to: string;
  code: string;
  purpose: 'verify_email' | 'login_otp';
  recipientName?: string;
}

export interface SendOtpEmailResult {
  deliveryMode: 'gmail' | 'resend' | 'preview';
  devPreviewCode?: string;
}

export async function sendOtpEmail(params: SendOtpEmailParams): Promise<SendOtpEmailResult> {
  const { to, code, purpose, recipientName } = params;
  const subject =
    purpose === 'verify_email'
      ? `${code} is your Bloomie email verification code`
      : `${code} is your Bloomie sign-in code`;

  const greeting = recipientName ? `Hi ${recipientName},` : 'Hi there,';
  const actionLine =
    purpose === 'verify_email'
      ? 'Use the 6-digit code below to verify your email address and activate your Bloomie account:'
      : 'Use the 6-digit code below to sign in to your Bloomie workspace:';

  const html = `
    <div style="font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; background: #FCF4F6; border-radius: 20px;">
      <div style="background: #FFFFFF; border-radius: 16px; padding: 28px; border: 1px solid #F7D6DF;">
        <h1 style="margin: 0 0 12px; font-family: Georgia, serif; font-size: 22px; color: #2D2A2E;">Bloomie<span style="color: #EE5D7E;">.</span></h1>
        <p style="margin: 0 0 10px; font-size: 14px; color: #443E40;">${greeting}</p>
        <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.5; color: #443E40;">${actionLine}</p>
        <div style="background: #FDEEF1; border: 1px solid #F8CCD6; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 20px;">
          <span style="font-family: ui-monospace, SFMono-Regular, monospace; font-size: 30px; font-weight: 700; letter-spacing: 0.35em; color: #EE5D7E;">${code}</span>
        </div>
        <p style="margin: 0; font-size: 12px; color: #8C8385;">This code expires in 10 minutes. If you didn't request this email, you can safely ignore it.</p>
      </div>
    </div>
  `;

  // 1. Gmail SMTP (free, works for ANY recipient email with no custom domain required)
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '');
  if (gmailUser && gmailAppPassword) {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailAppPassword,
      },
    });

    await transporter.sendMail({
      from: process.env.EMAIL_FROM || `Bloomie <${gmailUser}>`,
      to,
      subject,
      text: `${greeting}\n\n${actionLine}\n\n${code}\n\nThis code expires in 10 minutes.`,
      html,
    });

    console.log(`[Mailer] Sent ${purpose} OTP email to ${to} via Gmail SMTP.`);
    return { deliveryMode: 'gmail' };
  }

  // 2. Resend HTTP API (optional, if a custom domain is verified on Resend)
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (resendApiKey) {
    const from = process.env.EMAIL_FROM || 'Bloomie <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      console.error('[Mailer] Resend delivery failed:', res.status, errBody);
      throw new Error('Could not send verification email. Please check your email configuration.');
    }

    console.log(`[Mailer] Sent ${purpose} OTP email to ${to} via Resend.`);
    return { deliveryMode: 'resend' };
  }

  // 3. Local / preview fallback when no email provider is configured yet
  console.log(`[Mailer][Preview] ${purpose} code for ${to}: ${code} (expires in 10 min)`);
  return {
    deliveryMode: 'preview',
    devPreviewCode: code,
  };
}
