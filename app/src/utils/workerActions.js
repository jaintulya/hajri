import { Alert } from 'react-native';
import { apiFetch } from '../api/client';
import { formatTemplate, getStrings } from '../strings';

/**
 * Shows a destructive confirmation dialog and permanently deletes a worker and their records.
 */
export function confirmDeleteWorker({
  worker,
  language = 'en',
  onStart,
  onSuccess,
  onError,
  onFinally,
}) {
  if (!worker) return;
  const t = getStrings(language);
  Alert.alert(
    t.workerForm.deleteWorkerTitle,
    formatTemplate(t.workerForm.deleteWorkerBody, { name: worker.name }),
    [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.workerForm.deleteWorkerButton,
        style: 'destructive',
        onPress: async () => {
          if (onStart) onStart();
          try {
            await apiFetch(`/api/workers/${worker.id}`, {
              method: 'DELETE',
              language,
            });
            if (onSuccess) onSuccess();
          } catch (err) {
            if (onError) {
              onError(err && err.message ? err.message : t.common.unexpectedError);
            }
          } finally {
            if (onFinally) onFinally();
          }
        },
      },
    ]
  );
}
