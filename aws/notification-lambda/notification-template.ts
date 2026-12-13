import type { NotificationPayload } from '../../supabase/functions/_shared/notification-email.ts'

const templates = {
  booking_confirmation: 'Your appointment was booked',
  appointment_rescheduled: 'Your appointment was rescheduled',
  appointment_cancelled: 'Your appointment was cancelled',
  appointment_reminder: 'Your appointment is coming up',
  intake_reminder: 'Complete your intake before your appointment',
} satisfies Record<NotificationPayload['eventType'], string>

const htmlEscapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (character) => htmlEscapes[character] ?? character)
}

export function renderNotification(payload: NotificationPayload, portalOrigin: string) {
  const title = templates[payload.eventType]
  const date = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'full',
    timeStyle: 'long',
    timeZone: payload.timeZone,
  }).format(new Date(payload.startsAt))
  const path = payload.eventType === 'intake_reminder' ? '/patient/intake' : '/patient/appointments'
  const portal = new URL(path, portalOrigin)
  portal.searchParams.set('clinic', payload.clinicId)
  const details = [title + '.', payload.clinicName, date]
  const demoNotice = 'Fictional DentalFlow AI demonstration. Do not use for clinical care.'
  return {
    subject: '[DentalFlow AI demo] ' + title,
    text: [...details, 'Open the patient portal: ' + portal.href, demoNotice].join('\n\n'),
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background:#f5f7fa;color:#1f2937;font-family:Arial,sans-serif">
<main style="max-width:34rem;margin:auto;padding:1.5rem">
<p style="color:#075985">DentalFlow AI</p>
<h1 style="font-size:1.5rem">${escapeHtml(title)}</h1>
<p>${escapeHtml(payload.clinicName)}</p><p>${escapeHtml(date)}</p>
<p><a href="${escapeHtml(portal.href)}">Open the patient portal</a></p>
<p style="font-size:.9rem">${demoNotice}</p>
</main></body></html>`,
  }
}
