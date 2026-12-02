import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ConfirmDialog, Tooltip } from '@/components/ui';
import { API_PATHS } from '@/config/constants';
import { useErrorMessage, useToast } from '@/hooks/useFeedback';
import { apiDelete } from '@/lib/http';

/** Administrator action: the user links Google again and gets new recovery codes at the next sign-in. */
export const ResetMfaButton = ({ user }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [open, setOpen] = useState(false);

  const reset = useMutation({
    mutationFn: () => apiDelete(`${API_PATHS.users}/${user.id}/mfa`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      toast('success', t('users.mfaResetDone', { name: user.fullName }));
    },
    onError: (error) => toast('error', errorMessage(error)),
    onSettled: () => setOpen(false),
  });

  if (!user.mfaEnrolled) return null;

  return (
    <>
      <Tooltip content={t('users.resetMfa')}>
        <Button
          variant="ghost"
          size="iconSm"
          aria-label={`${t('users.resetMfa')} ${user.fullName}`}
          onClick={() => setOpen(true)}
        >
          <ShieldOff className="size-4" />
        </Button>
      </Tooltip>
      <ConfirmDialog
        open={open}
        title={t('users.resetMfa')}
        message={t('users.resetMfaMessage', { name: user.fullName })}
        confirmLabel={t('users.resetMfaConfirm')}
        loading={reset.isPending}
        onConfirm={() => reset.mutate()}
        onCancel={() => setOpen(false)}
      />
    </>
  );
};
