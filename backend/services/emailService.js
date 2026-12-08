import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let cachedEtherealAccount = null;
let cachedEtherealPromise = null;

function formatInr(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hasRealSmtpConfig() {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

async function resolveTransporter(customTransporter = null) {
  if (customTransporter) {
    return {
      transporter: customTransporter,
      transportMode: 'custom',
      isEthereal: false,
      fromAddress: env.SMTP_FROM,
    };
  }

  if (hasRealSmtpConfig()) {
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
    return {
      transporter,
      transportMode: 'smtp',
      isEthereal: false,
      fromAddress: env.SMTP_FROM || env.SMTP_USER,
    };
  }

  if (!cachedEtherealAccount) {
    if (!cachedEtherealPromise) {
      cachedEtherealPromise = nodemailer.createTestAccount().catch((err) => {
        cachedEtherealPromise = null;
        throw err;
      });
    }
    cachedEtherealAccount = await cachedEtherealPromise;
  }

  const transporter = nodemailer.createTransport({
    host: cachedEtherealAccount.smtp.host,
    port: cachedEtherealAccount.smtp.port,
    secure: cachedEtherealAccount.smtp.secure,
    auth: {
      user: cachedEtherealAccount.user,
      pass: cachedEtherealAccount.pass,
    },
  });

  return {
    transporter,
    transportMode: 'ethereal',
    isEthereal: true,
    fromAddress: env.SMTP_FROM || `AutoSLA Alerts <${cachedEtherealAccount.user}>`,
  };
}

/**
 * Low-level mail sender supporting configured SMTP with automatic Ethereal fallback.
 * Never throws; returns structured delivery metadata suitable for storing on TicketWorkflow.
 */
export async function sendEmail({ to, subject, text, html, kind = 'NOTIFICATION' }, options = {}) {
  const recipient = String(to || '').trim();
  if (!recipient) {
    return {
      status: 'FAILED',
      kind,
      recipient: '',
      subject: String(subject || ''),
      transport: hasRealSmtpConfig() ? 'smtp' : 'ethereal',
      messageId: '',
      previewUrl: '',
      sentAt: null,
      error: 'Missing email recipient address.',
    };
  }

  let transportMode = hasRealSmtpConfig() ? 'smtp' : 'ethereal';
  try {
    const resolved = await resolveTransporter(options.transporter);
    transportMode = resolved.transportMode;

    const info = await resolved.transporter.sendMail({
      from: resolved.fromAddress,
      to: recipient,
      subject,
      text,
      html,
    });

    const previewUrl = resolved.isEthereal
      ? nodemailer.getTestMessageUrl(info) || ''
      : '';

    return {
      status: 'SENT',
      kind,
      recipient,
      subject,
      transport: transportMode,
      messageId: String(info?.messageId || ''),
      previewUrl,
      sentAt: new Date(),
      error: '',
    };
  } catch (err) {
    console.error('[AutoSLA Email] Delivery failed:', err.message);
    return {
      status: 'FAILED',
      kind,
      recipient,
      subject: String(subject || ''),
      transport: transportMode,
      messageId: '',
      previewUrl: '',
      sentAt: null,
      error: err.message || 'Email delivery error.',
    };
  }
}

export function buildWorkflowEmailContent({ workflow, account, recipientOverride }) {
  const ai = workflow.aiAssessment || {};
  const company = account?.companyName || workflow.accountId;
  const finalCredit = workflow.approvedCreditAmount ?? ai.calculatedCredit ?? 0;
  const gst = workflow.gstBreakdown || {};

  if (workflow.status === 'PENDING_APPROVAL') {
    const recipient = String(
      recipientOverride || env.MANAGER_ALERT_EMAIL || 'emmadivashishta@gmail.com'
    ).trim();
    const reasons = (ai.escalationReasons || []).map((r) => `- ${r}`).join('\n') || '- Guardrail triggered';
    const reasonsHtml = (ai.escalationReasons || [])
      .map((r) => `<li>${escapeHtml(r)}</li>`)
      .join('') || '<li>Guardrail triggered</li>';
    const subject = `[AutoSLA Escalation] ${workflow.ticketId} requires Manager Approval (${company})`;

    const text = [
      `AutoSLA Human Approval Alert`,
      ``,
      `Ticket: ${workflow.ticketId}`,
      `Account: ${company} (${workflow.accountId}, ${account?.tier || 'STANDARD'})`,
      `Service: ${ai.extractedService || 'UNKNOWN'}`,
      `Calculated SLA Credit: ${formatInr(ai.calculatedCredit || 0)}`,
      ``,
      `Triggered Policy Gates:`,
      reasons,
      ``,
      `Customer Claim:`,
      workflow.claimText,
      ``,
      `Review in AutoSLA: ${env.FRONTEND_URL || 'https://frontend-seven-mu-55.vercel.app'}`,
    ].join('\n');

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:640px;color:#0f172a;line-height:1.5">
        <h2 style="margin:0 0 8px;color:#4338ca">AutoSLA Escalation Alert</h2>
        <p style="margin:0 0 16px;color:#475569">Ticket <strong>${escapeHtml(workflow.ticketId)}</strong> paused at the Human Approval Gate and requires Manager/Admin sign-off.</p>
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px">
          <tr><td style="padding:6px 10px;border:1px solid #cbd5e1;background:#f8fafc"><strong>Account</strong></td><td style="padding:6px 10px;border:1px solid #cbd5e1">${escapeHtml(company)} (${escapeHtml(workflow.accountId)})</td></tr>
          <tr><td style="padding:6px 10px;border:1px solid #cbd5e1;background:#f8fafc"><strong>Extracted Service</strong></td><td style="padding:6px 10px;border:1px solid #cbd5e1">${escapeHtml(ai.extractedService || 'UNKNOWN')}</td></tr>
          <tr><td style="padding:6px 10px;border:1px solid #cbd5e1;background:#f8fafc"><strong>AI Recommended Credit</strong></td><td style="padding:6px 10px;border:1px solid #cbd5e1"><strong>${escapeHtml(formatInr(ai.calculatedCredit || 0))}</strong></td></tr>
        </table>
        <p style="margin:0 0 6px"><strong>Triggered Guardrails:</strong></p>
        <ul style="margin:0 0 16px;padding-left:20px">${reasonsHtml}</ul>
        <p style="margin:0 0 16px"><strong>Claim:</strong> ${escapeHtml(workflow.claimText)}</p>
        <p><a href="${escapeHtml(env.FRONTEND_URL || 'https://frontend-seven-mu-55.vercel.app')}" style="display:inline-block;padding:10px 16px;background:#4f46e5;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold">Open Approval Queue</a></p>
      </div>
    `;

    return { kind: 'MANAGER_ESCALATION_ALERT', to: recipient, subject, text, html };
  }

  const recipient = String(
    recipientOverride ||
      workflow.customerEmail ||
      account?.contactEmail ||
      env.MANAGER_ALERT_EMAIL ||
      'emmadivashishta@gmail.com'
  ).trim();

  const isRejected = workflow.status === 'REJECTED';
  const subject = isRejected
    ? `[AutoSLA Update] SLA Claim ${workflow.ticketId} — Review Outcome`
    : `[AutoSLA Credit Note] ${workflow.ticketId} — ${formatInr(finalCredit)} Issued`;

  const gstLines = !isRejected && finalCredit > 0
    ? [
        ``,
        `Indian B2B GST Credit Note Summary (SAC ${gst.sacCode || '998314'}):`,
        `- Ledger Receipt ID: ${workflow.ledgerId || 'N/A'}`,
        `- Taxable Base: ${formatInr(gst.taxableBaseInr || 0)}`,
        `- CGST (9%): ${formatInr(gst.cgst9PercentInr || 0)}`,
        `- SGST (9%): ${formatInr(gst.sgst9PercentInr || 0)}`,
        `- Total Credit Issued: ${formatInr(finalCredit)}`,
      ]
    : [];

  const text = [
    ai.draftedCustomerReply || `Hello ${company} team, here is the resolution update for ticket ${workflow.ticketId}.`,
    ...gstLines,
    workflow.reviewNotes ? `\nReviewer Note: ${workflow.reviewNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const gstHtml = !isRejected && finalCredit > 0
    ? `
      <table style="width:100%;border-collapse:collapse;margin:16px 0">
        <tr><th colspan="2" style="text-align:left;padding:8px 10px;background:#f1f5f9;border:1px solid #cbd5e1">B2B GST Credit Note (${escapeHtml(workflow.ledgerId || workflow.ticketId)}) • SAC ${escapeHtml(gst.sacCode || '998314')}</th></tr>
        <tr><td style="padding:6px 10px;border:1px solid #cbd5e1">Taxable Base Value</td><td style="padding:6px 10px;border:1px solid #cbd5e1;text-align:right">${escapeHtml(formatInr(gst.taxableBaseInr || 0))}</td></tr>
        <tr><td style="padding:6px 10px;border:1px solid #cbd5e1">CGST @ 9%</td><td style="padding:6px 10px;border:1px solid #cbd5e1;text-align:right">${escapeHtml(formatInr(gst.cgst9PercentInr || 0))}</td></tr>
        <tr><td style="padding:6px 10px;border:1px solid #cbd5e1">SGST @ 9%</td><td style="padding:6px 10px;border:1px solid #cbd5e1;text-align:right">${escapeHtml(formatInr(gst.sgst9PercentInr || 0))}</td></tr>
        <tr style="background:#ecfdf5;font-weight:bold"><td style="padding:6px 10px;border:1px solid #cbd5e1">Total Credit Issued</td><td style="padding:6px 10px;border:1px solid #cbd5e1;text-align:right">${escapeHtml(formatInr(finalCredit))}</td></tr>
      </table>
    `
    : '';

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:640px;color:#0f172a;line-height:1.5">
      <h2 style="margin:0 0 8px;color:#0f172a">AutoSLA Resolution — ${escapeHtml(workflow.ticketId)}</h2>
      <p style="margin:0 0 12px;color:#475569">Account: <strong>${escapeHtml(company)}</strong> (${escapeHtml(workflow.accountId)}) • Status: <strong>${escapeHtml(workflow.status)}</strong></p>
      <div style="padding:12px 14px;background:#f8fafc;border-left:4px solid #4f46e5;margin-bottom:16px">
        ${escapeHtml(ai.draftedCustomerReply || '')}
      </div>
      ${gstHtml}
      ${workflow.reviewNotes ? `<p style="color:#475569;font-size:13px"><strong>Reviewer Note:</strong> ${escapeHtml(workflow.reviewNotes)}</p>` : ''}
    </div>
  `;

  return { kind: 'CUSTOMER_RESOLUTION', to: recipient, subject, text, html };
}

export async function dispatchWorkflowEmail(
  { workflow, account = null, recipientOverride = '' },
  options = {}
) {
  const mailPayload = buildWorkflowEmailContent({ workflow, account, recipientOverride });
  return sendEmail(mailPayload, options);
}
