// src/hooks/useEstAdmin.ts
// L'utilisateur connecté a-t-il un profil ADMIN actif ? (même règle que ProtectedRoute)
import { useSelector } from 'react-redux';
import type { RootState } from '../app/store';

export function useEstAdmin(): boolean {
  const user = useSelector((state: RootState) => state.auth.user);
  return !!user?.profiles?.some((p) => p.profile?.profil === 'ADMIN' && (p.status ?? 'ACTIF') === 'ACTIF');
}
