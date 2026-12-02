import { useEffect } from 'react';

/** Copies field-level validation messages from a server 400 response onto the matching form fields. */
export const useApplyFieldErrors = (error, setError) => {
  useEffect(() => {
    if (!error) return;
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      setError(field, { type: 'server', message });
    }
  }, [error, setError]);
};
