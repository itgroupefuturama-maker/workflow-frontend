import { dureeToast, pushToast } from './toastStore';

// Remplacement drop-in de window.alert() : import { toast } from '.../components/Toast/toast'
export const toast = {
  success: (message: string, title?: string) => pushToast('success', message, title, dureeToast('success')),
  error: (message: string, title?: string) => pushToast('error', message, title, dureeToast('error')),
  warning: (message: string, title?: string) => pushToast('warning', message, title, dureeToast('warning')),
  info: (message: string, title?: string) => pushToast('info', message, title, dureeToast('info')),
  // Toast cliquable (ex. notification temps réel qui ouvre la page concernée)
  notification: (message: string, title?: string, onClick?: () => void) =>
    pushToast('info', message, title, dureeToast('info') + 2000, onClick),
};
