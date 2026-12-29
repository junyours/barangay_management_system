export const validators = {
  email: (email: string): boolean => {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
  },

  phone: (phone: string): boolean => {
    const re = /^(\+?63)?[0-9]{10,11}$/;
    return re.test(phone);
  },

  password: (password: string): boolean => {
    return password.length >= 8;
  },

  required: (value: any): boolean => {
    if (value === null || value === undefined) return false;
    if (typeof value === 'string') return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    return true;
  },

  minLength: (value: string, min: number): boolean => {
    return value.length >= min;
  },

  maxLength: (value: string, max: number): boolean => {
    return value.length <= max;
  },

  numeric: (value: string): boolean => {
    return /^[0-9]+$/.test(value);
  },

  decimal: (value: string): boolean => {
    return /^[0-9]+(\.[0-9]+)?$/.test(value);
  },

  date: (value: string): boolean => {
    const date = new Date(value);
    return date instanceof Date && !isNaN(date.getTime());
  },

  age: (value: string, min: number = 0, max: number = 150): boolean => {
    const birthDate = new Date(value);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age >= min && age <= max;
  },

  validateForm: (data: Record<string, any>, rules: Record<string, any>): Record<string, string> => {
    const errors: Record<string, string> = {};
    
    for (const [field, fieldRules] of Object.entries(rules)) {
      const value = data[field];
      
      for (const rule of fieldRules) {
        const [ruleName, ...params] = rule.split(':');
        
        switch (ruleName) {
          case 'required':
            if (!validators.required(value)) {
              errors[field] = `${field} is required`;
            }
            break;
          case 'email':
            if (value && !validators.email(value)) {
              errors[field] = `Invalid email address`;
            }
            break;
          case 'phone':
            if (value && !validators.phone(value)) {
              errors[field] = `Invalid phone number`;
            }
            break;
          case 'min':
            const min = parseInt(params[0]);
            if (value && value.length < min) {
              errors[field] = `Must be at least ${min} characters`;
            }
            break;
          case 'max':
            const max = parseInt(params[0]);
            if (value && value.length > max) {
              errors[field] = `Must be at most ${max} characters`;
            }
            break;
          case 'numeric':
            if (value && !validators.numeric(value)) {
              errors[field] = `Must be a number`;
            }
            break;
          case 'decimal':
            if (value && !validators.decimal(value)) {
              errors[field] = `Must be a decimal number`;
            }
            break;
          case 'date':
            if (value && !validators.date(value)) {
              errors[field] = `Invalid date`;
            }
            break;
        }
      }
    }
    
    return errors;
  },
};

export default validators;