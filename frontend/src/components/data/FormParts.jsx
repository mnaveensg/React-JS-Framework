import { useTranslation } from 'react-i18next';
import { Alert, Button } from '@/components/ui';
import { useErrorMessage } from '@/hooks/useFeedback';

export const ServerError = ({ error }) => {
  const errorMessage = useErrorMessage();
  return error ? <Alert variant="error">{errorMessage(error)}</Alert> : null;
};

export const FormActions = ({ onCancel, isSubmitting, submitLabel, disabled }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
      <Button variant="cancel" onClick={onCancel} disabled={isSubmitting}>
        {t('common.cancel')}
      </Button>
      <Button variant="save" type="submit" loading={isSubmitting} disabled={disabled}>
        {submitLabel ?? t('common.save')}
      </Button>
    </div>
  );
};
