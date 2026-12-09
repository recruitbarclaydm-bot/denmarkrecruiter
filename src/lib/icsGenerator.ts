import { VfsAppointment } from '@/types';

const toIcsUtcString = (date: Date): string => {
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(
    date.getUTCHours()
  )}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
};

export const generateAndDownloadVfsIcs = (
  appointment: VfsAppointment,
  candidateName: string,
  passportNumber: string,
  caseOrderId: string,
  employerName: string
) => {
  const now = new Date();
  const dtStamp = toIcsUtcString(now);

  const parsedStart = appointment.isoDateTime ? new Date(appointment.isoDateTime) : new Date(Date.now() + 14 * 86400000);
  const startDate = isNaN(parsedStart.getTime()) ? new Date(Date.now() + 14 * 86400000) : parsedStart;
  const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);

  const dtStart = toIcsUtcString(startDate);
  const dtEnd = toIcsUtcString(endDate);
  const centerTitle = appointment.centerName || 'Designated Visa Application Center (VFS / Embassy)';

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Danish Agency for International Recruitment and Integration (SIRI)//VFS Desk//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:vfs-biometrics-${Date.now()}@dmrec.in.net`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:SIRI Biometrics Appointment - ${candidateName} (${appointment.refNumber})`,
    `DESCRIPTION:Danish Agency for International Recruitment and Integration (SIRI)\\nApplicant: ${candidateName} (Passport: ${passportNumber})\\nEmployer: ${employerName}\\nCase Order ID: ${caseOrderId}\\nReference: ${appointment.refNumber}\\nAction: In-person Biometrics & Original Passport Presentation\\nPlease arrive 15 minutes before the scheduled time slot.`,
    `LOCATION:${centerTitle}${appointment.address ? `, ${appointment.address}` : ''}`,
    'STATUS:CONFIRMED',
    'CLASS:PUBLIC',
    'TRANSP:OPAQUE',
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    'DESCRIPTION:Reminder: Biometrics Appointment in 2 hours',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([icsLines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `SIRI_Biometrics_Appointment_${candidateName.replace(/\s+/g, '_')}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
