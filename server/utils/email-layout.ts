// One plain, client-safe layout for every transactional email. Email clients ignore <style>
// blocks and Tailwind, so inline styles are the only option here (the one exception to the
// Tailwind-only rule, which applies to Vue files).

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface TransactionalEmail {
  appName: string
  heading: string
  // Already-escaped HTML for the body.
  bodyHtml: string
  // The plain-text version, written by the caller — derived text reads badly.
  text: string
  // A short grey note under the body.
  note?: string
}

export function renderTransactionalEmail(email: TransactionalEmail): { html: string; text: string } {
  const appName = escapeHtml(email.appName)
  const note = email.note
    ? `<p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#64748b;">${escapeHtml(email.note)}</p>`
    : ''
  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border-radius:12px;padding:32px;">
        <tr><td style="font-size:14px;font-weight:700;color:#2563eb;">${appName}</td></tr>
        <tr><td style="padding-top:16px;font-size:22px;font-weight:700;color:#0f172a;">${escapeHtml(email.heading)}</td></tr>
        <tr><td style="padding-top:16px;font-size:16px;line-height:1.6;">${email.bodyHtml}${note}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
  const text = `${email.appName}\n\n${email.heading}\n\n${email.text}${email.note ? `\n\n${email.note}` : ''}\n`
  return { html, text }
}
