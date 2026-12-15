import { Resolver } from "node:dns/promises";
import nodemailer from "nodemailer";

type ContactMail = {
  name: string;
  email: string;
  message: string;
};

function smtpSettings() {
  const user = process.env.SMTP_USER?.trim() || "";
  const pass = process.env.SMTP_PASS || "";
  const to = process.env.CONTACT_TO?.trim() || user;
  const host = process.env.SMTP_HOST?.trim() || "smtp.hostinger.com";
  const port = Number(process.env.SMTP_PORT || 465);
  return { user, pass, to, host, port };
}

export function contactMailConfigured() {
  const { user, pass, to } = smtpSettings();
  return Boolean(user && pass && to);
}

async function smtpAddress(host: string) {
  const resolver = new Resolver();
  resolver.setServers(["1.1.1.1", "8.8.8.8"]);
  try {
    const addresses = await resolver.resolve4(host);
    if (addresses[0]) return addresses[0];
  } catch {
    /* Use the hostname when public DNS is unavailable. */
  }
  return host;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function contactEmailBodies({ name, email, message }: ContactMail) {
  const sentAt = new Date().toLocaleString("ar", {
    timeZone: "Asia/Damascus",
    dateStyle: "full",
    timeStyle: "short",
  });
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeMessage = escapeHtml(message).replace(/\r\n|\r|\n/g, "<br>");
  const safeWhen = escapeHtml(sentAt);
  const replyHref = `mailto:${encodeURIComponent(email)}`;

  const text = [
    "DICODWA",
    "رسالة جديدة من نموذج تواصل معنا",
    "",
    `التاريخ: ${sentAt}`,
    `الاسم: ${name}`,
    `البريد: ${email}`,
    "",
    "الرسالة",
    "────────",
    message,
    "────────",
    "",
    "يمكن الرد مباشرة على هذا البريد ليصل إلى صاحب الرسالة.",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>رسالة جديدة — DICODWA</title>
  </head>
  <body style="margin:0;padding:0;background:#f4f0e6;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">رسالة جديدة من ${safeName}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f0e6;padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e6dcc4;">
            <tr>
              <td style="background:#3a3122;padding:28px 32px 24px;">
                <div style="font-family:Georgia,'Times New Roman',serif;letter-spacing:0.32em;color:#dbbb7a;font-size:13px;">DICODWA</div>
                <div style="margin-top:10px;font-family:Tahoma,Arial,sans-serif;color:#f9e7ac;font-size:22px;line-height:1.4;">رسالة جديدة</div>
                <div style="margin-top:6px;font-family:Tahoma,Arial,sans-serif;color:rgba(249,231,172,0.78);font-size:13px;">من نموذج تواصل معنا</div>
              </td>
            </tr>
            <tr>
              <td style="height:4px;background:#86733f;font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:26px 32px 8px;font-family:Tahoma,Arial,sans-serif;color:#3a3122;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="padding:0 0 14px;font-size:13px;color:#8a7b62;">${safeWhen}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 0;border-top:1px solid #efe6d2;">
                      <div style="font-size:12px;letter-spacing:0.04em;color:#8a7b62;">الاسم</div>
                      <div style="margin-top:4px;font-size:16px;line-height:1.5;">${safeName}</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:12px 0;border-top:1px solid #efe6d2;">
                      <div style="font-size:12px;letter-spacing:0.04em;color:#8a7b62;">البريد</div>
                      <div style="margin-top:4px;font-size:16px;line-height:1.5;"><a href="${replyHref}" style="color:#86733f;text-decoration:none;">${safeEmail}</a></div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:8px 32px 4px;font-family:Tahoma,Arial,sans-serif;">
                <div style="font-size:12px;letter-spacing:0.04em;color:#8a7b62;">الرسالة</div>
              </td>
            </tr>
            <tr>
              <td style="padding:8px 32px 28px;">
                <div style="font-family:Tahoma,Arial,sans-serif;background:#fbf8f1;border:1px solid #efe6d2;border-radius:14px;padding:18px 18px;color:#3a3122;font-size:16px;line-height:1.8;">${safeMessage}</div>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:0 32px 32px;font-family:Tahoma,Arial,sans-serif;">
                <a href="${replyHref}" style="display:inline-block;background:#3a3122;color:#f9e7ac;text-decoration:none;border-radius:999px;padding:12px 28px;font-size:15px;">الرد على الرسالة</a>
                <div style="margin-top:14px;font-size:12px;line-height:1.6;color:#8a7b62;">الرد من بريدك يصل مباشرة إلى صاحب الرسالة.</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { text, html };
}

export async function sendContactEmail({ name, email, message }: ContactMail) {
  const { user, pass, to, host, port } = smtpSettings();
  if (!user || !pass || !to) {
    throw new Error("mail_not_configured");
  }

  const address = await smtpAddress(host);
  const transport = nodemailer.createTransport({
    host: address,
    port,
    secure: port === 465,
    auth: { user, pass },
    tls: { servername: host },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });

  const safeName = name.replace(/[\r\n]+/g, " ").slice(0, 120);
  const { text, html } = contactEmailBodies({ name, email, message });

  await transport.sendMail({
    from: `"DICODWA" <${user}>`,
    to,
    replyTo: email,
    subject: `DICODWA — رسالة من ${safeName}`,
    text,
    html,
  });
}
