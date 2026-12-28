import "server-only";
import nodemailer from "nodemailer";

// Gmail with an "App password" (GMAIL_USER + GMAIL_APP_PASSWORD). SMTP_URL overrides it for testing or another provider.
export function mailReady(): boolean {
  return Boolean(process.env.SMTP_URL || (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD));
}

async function send(to: string, subject: string, text: string) {
  if (!mailReady()) return;
  const transport = process.env.SMTP_URL
    ? nodemailer.createTransport(process.env.SMTP_URL)
    : nodemailer.createTransport({
        service: "gmail",
        auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "") },
      });
  const from = `"Shri.ai" <${process.env.GMAIL_USER || "no-reply@localhost"}>`;
  try {
    await transport.sendMail({ from, to, subject, text });
  } catch (e) {
    console.error("mail failed", e);
  }
}

// The member's name is left out on purpose: anyone can type any name at sign-up.
export const sendResetCode = (to: string, code: string) =>
  send(to, `${code} is your Shri.ai password reset code`,
    `Your password reset code is ${code}.\n\nIt works for 10 minutes. If you didn't ask for it, ignore this email: your password has not changed.\n\nShri.ai`);

export const sendPasswordChanged = (to: string) =>
  send(to, "Your Shri.ai password was changed",
    "The password of your Shri.ai account was just changed.\n\nIf this wasn't you, contact support from the Contact page right away.\n\nShri.ai");
