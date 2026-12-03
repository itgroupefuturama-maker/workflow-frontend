export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: number;
  type: ToastType;
  title?: string;
  message: string;
  duration: number;
  onClick?: () => void;
}

type Listener = (toasts: ToastItem[]) => void;

// Réglages communs à l'agence (Paramètres de l'application › Notifications, stockés en base).
export type PositionToast = 'top-right' | 'top-left' | 'top-center' | 'bottom-right' | 'bottom-left' | 'bottom-center';
let reglages: { dureeMs: number; position: PositionToast } = { dureeMs: 5000, position: 'top-right' };
const ecouteursReglages = new Set<() => void>();

export function configurerToasts(r: { dureeMs: number; position: PositionToast }) {
  reglages = { dureeMs: Math.min(Math.max(r.dureeMs || 5000, 1000), 60000), position: r.position };
  ecouteursReglages.forEach((f) => f());
}
export const reglagesToasts = () => reglages;
export function abonnerReglagesToasts(f: () => void) {
  ecouteursReglages.add(f);
  return () => { ecouteursReglages.delete(f); };
}
/** Durée d'un toast : la durée réglée, un peu plus longue pour les avertissements et les erreurs (à lire) */
export const dureeToast = (type: ToastType) =>
  reglages.dureeMs + (type === 'error' ? 2000 : type === 'warning' ? 1000 : 0);

let toasts: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((listener) => listener(toasts));
}

export function subscribe(listener: Listener) {
  listeners.add(listener);
  listener(toasts);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function pushToast(type: ToastType, message: string, title?: string, duration = 5000, onClick?: () => void) {
  const id = nextId++;
  toasts = [...toasts, { id, type, title, message, duration, onClick }];
  emit();
  if (duration > 0) {
    setTimeout(() => dismissToast(id), duration);
  }
  return id;
}
