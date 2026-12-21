import type { TemporaryPassword } from './users-api';

export const IMPORT_TEMPLATE =
  'username,email,first_name,last_name,role\n' +
  'ada.lovelace,ada.lovelace@example.edu,Ada,Lovelace,student\n';

function quote(value: string) {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** One-time credentials file handed to the administrator after an import. */
export function credentialsCsv(credentials: TemporaryPassword[]) {
  return (
    'username,temporary_password\n' +
    credentials
      .map((row) => `${quote(row.username)},${quote(row.temporary_password)}`)
      .join('\n') +
    '\n'
  );
}

export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
