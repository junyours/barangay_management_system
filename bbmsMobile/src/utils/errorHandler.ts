import { Alert } from 'react-native';

export type ErrorType = 'network' | 'validation' | 'server' | 'auth' | 'unknown';

export interface AppError {
  type: ErrorType;
  message: string;
  originalError?: any;
  fieldErrors?: Record<string, string[]>;
}

export const errorHandler = {
  handle: (error: any): AppError => {
    // Network error
    if (error.message === 'Network Error' || error.code === 'ECONNABORTED') {
      return {
        type: 'network',
        message: 'Network error. Please check your internet connection.',
        originalError: error,
      };
    }

    // Validation error
    if (error.response?.status === 422) {
      const errors = error.response?.data?.errors || {};
      const fieldErrors: Record<string, string[]> = {};
      const messages: string[] = [];

      if (typeof errors === 'object') {
        Object.entries(errors).forEach(([field, fieldMessages]) => {
          if (Array.isArray(fieldMessages)) {
            fieldErrors[field] = fieldMessages;
            messages.push(...fieldMessages);
          }
        });
      }

      return {
        type: 'validation',
        message: messages.join('\n') || 'Validation error. Please check your input.',
        fieldErrors,
        originalError: error,
      };
    }

    // Authentication error
    if (error.response?.status === 401 || error.response?.status === 403) {
      return {
        type: 'auth',
        message: error.response?.data?.message || 'Authentication failed. Please login again.',
        originalError: error,
      };
    }

    // Server error
    if (error.response?.status && error.response.status >= 500) {
      return {
        type: 'server',
        message: 'Server error. Please try again later.',
        originalError: error,
      };
    }

    // Unknown error
    return {
      type: 'unknown',
      message: error.response?.data?.message || error.message || 'An unexpected error occurred.',
      originalError: error,
    };
  },

  showAlert: (error: any, onRetry?: () => void): void => {
    const appError = errorHandler.handle(error);

    Alert.alert(
      'Error',
      appError.message,
      [
        { text: 'OK', style: 'default' },
        ...(onRetry ? [{ text: 'Retry', onPress: onRetry }] : []),
      ],
      { cancelable: true }
    );
  },

  getFieldError: (appError: AppError, field: string): string | undefined => {
    if (appError.type !== 'validation' || !appError.fieldErrors) {
      return undefined;
    }
    const fieldErrors = appError.fieldErrors[field];
    return fieldErrors?.[0];
  },

  hasFieldErrors: (appError: AppError): boolean => {
    return appError.type === 'validation' && 
           appError.fieldErrors !== undefined && 
           Object.keys(appError.fieldErrors).length > 0;
  },

  isNetworkError: (error: any): boolean => {
    return error.message === 'Network Error' || error.code === 'ECONNABORTED';
  },

  isValidationError: (error: any): boolean => {
    return error.response?.status === 422;
  },

  isAuthError: (error: any): boolean => {
    return error.response?.status === 401 || error.response?.status === 403;
  },

  isServerError: (error: any): boolean => {
    return error.response?.status && error.response.status >= 500;
  },
};

export default errorHandler;