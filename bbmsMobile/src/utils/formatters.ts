export const formatters = {
  currency: (amount: number): string => {
    return `₱${amount.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
  },

  date: (date: string | Date): string => {
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleDateString('en-PH', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  },

  dateShort: (date: string | Date): string => {
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleDateString('en-PH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  },

  dateTime: (date: string | Date): string => {
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleDateString('en-PH', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  },

  time: (date: string | Date): string => {
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleTimeString('en-PH', {
      hour: '2-digit',
      minute: '2-digit',
    });
  },

  phone: (phone: string): string => {
    // Format: +63 912 345 6789
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 11) {
      return `+63 ${cleaned.slice(1, 4)} ${cleaned.slice(4, 7)} ${cleaned.slice(7)}`;
    }
    if (cleaned.length === 10) {
      return `+63 ${cleaned.slice(0, 3)} ${cleaned.slice(3, 6)} ${cleaned.slice(6)}`;
    }
    return phone;
  },

  status: (status: string): string => {
    return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
  },

  fullName: (resident: { first_name: string; middle_name?: string | null; last_name: string; suffix?: string | null }): string => {
    let name = `${resident.first_name}`;
    if (resident.middle_name) {
      name += ` ${resident.middle_name}`;
    }
    name += ` ${resident.last_name}`;
    if (resident.suffix) {
      name += ` ${resident.suffix}`;
    }
    return name;
  },

  truncate: (text: string, length: number = 50): string => {
    if (text.length <= length) return text;
    return text.substring(0, length) + '...';
  },

  referenceNumber: (prefix: string, id: number): string => {
    const year = new Date().getFullYear();
    const padded = String(id).padStart(4, '0');
    return `${prefix}-${year}-${padded}`;
  },
};

export default formatters;