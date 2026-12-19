const nodemailer = require("nodemailer");
const { getEnv } = require("../../config/env");
const logger = require("../../utils/logger");

let customTransportFactory = null;

function setTransportFactory(factory) {
  customTransportFactory = factory;
}

function isSmtpConfigured(env) {
  return Boolean(env.EMAIL_HOST && env.EMAIL_USER && env.EMAIL_PASSWORD);
}

function createTransporter(env) {
  if (customTransportFactory) {
    return customTransportFactory(env);
  }
  return nodemailer.createTransport({
    host: env.EMAIL_HOST,
    port: env.EMAIL_PORT,
    secure: env.EMAIL_SECURE,
    auth: {
      user: env.EMAIL_USER,
      pass: env.EMAIL_PASSWORD,
    },
  });
}

async function sendEmail({ to, subject, text, html }) {
  const env = getEnv();
  if (!customTransportFactory && !isSmtpConfigured(env)) {
    return {
      configured: false,
      delivered: false,
      provider: "smtp",
      reason: "Email provider is not configured (EMAIL_HOST, EMAIL_USER, EMAIL_PASSWORD required)",
    };
  }

  try {
    const transporter = createTransporter(env);
    const info = await transporter.sendMail({
      from: env.EMAIL_FROM,
      to,
      subject,
      text,
      html,
    });

    const accepted = Array.isArray(info?.accepted) ? info.accepted : [];
    const delivered = accepted.length > 0;

    return {
      configured: true,
      delivered,
      provider: "smtp",
      messageId: info?.messageId || null,
      accepted,
      rejected: info?.rejected || [],
    };
  } catch (err) {
    logger.error("Email delivery failed", { message: err.message, to });
    return {
      configured: true,
      delivered: false,
      provider: "smtp",
      reason: "SMTP delivery failed",
    };
  }
}

module.exports = {
  sendEmail,
  setTransportFactory,
  isSmtpConfigured,
};
