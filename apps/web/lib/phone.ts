/** +994501234567 as +994 50 123 45 67. Numbers of other countries stay as they are. */
export const showPhone = (phone: string): string =>
  phone.replace(/^(\+994)(\d{2})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5');
