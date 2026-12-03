
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import axiosInstance from '../service/Axios';
import logoLong from '../assets/logoLong.jpg';
import {
  FiEye,
  FiEyeOff,
  FiLoader,
  FiArrowRight,
  FiAlertCircle,
} from 'react-icons/fi';

const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (isLoading) return;

    setError('');
    setIsLoading(true);

    try {
      const loginResponse = await axiosInstance.post('/auth/login', {
        email: email.trim(),
        motDePasse: password,
      });

      const { access_token } = loginResponse.data.data;

      const userResponse = await axiosInstance.get('/users/me', {
        headers: {
          Authorization: `Bearer ${access_token}`,
        },
      });

      const userData = userResponse.data.data;

      const fullUser = {
        id: userData.id,
        email: userData.email,
        nom: userData.nom || '',
        prenom: userData.prenom || '',
        profiles: userData.profiles,
        pseudo: userData.pseudo || '',
        departement: userData.departement || '',
        dateCreation: userData.dateCreation || '',
        dateActivation: userData.dateActivation || null,
        dateDesactivation: userData.dateDesactivation || null,
        status: userData.status || '',
        autorisation: userData.autorisation || [],
      };

      login({
        token: access_token,
        user: fullUser,
      });

      // Tout le monde arrive sur l'accueil du front office. Les administrateurs passent
      // au back office avec le bouton « Administration » de l'AppBar.
      navigate('/', { replace: true });
    } catch (err: any) {
      // Message du serveur : « Email ou mot de passe incorrect » ou « Compte désactivé »
      // (compte créé mais pas encore activé, désactivé ou supprimé — sécurité des comptes du 03/12).
      const msg: string | undefined = err?.response?.data?.message;
      const statut: number | undefined = err?.response?.status;
      setError(
        msg === 'Compte désactivé'
          ? "Votre compte n'est pas actif. Demandez à un administrateur de l'activer."
          : statut === 401
            ? msg || 'Email ou mot de passe incorrect.'
            : !err?.response
              ? 'Serveur injoignable. Vérifiez votre connexion et réessayez.'
              : msg || 'Connexion impossible. Veuillez réessayer.'
      );

      // Ne pas effacer tout le localStorage :
      // cela pourrait supprimer des données sans rapport avec la connexion.
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-linear-to-br from-marine-fonce via-marine to-marine-clair px-4 py-10 font-sans text-slate-900 sm:px-6">
      {/* Décoration : halos bleu ciel (couleurs du logo) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -right-32 h-112 w-112 rounded-full bg-ciel/40 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -left-32 h-96 w-96 rounded-full bg-ciel/20 blur-3xl"
      />

      {/* Formulaire */}
      <section className="relative w-full max-w-md">
        <div className="overflow-hidden rounded-2xl bg-white shadow-2xl shadow-marine-fonce/40">
          {/* Liseré aux couleurs de la société */}
          <div aria-hidden="true" className="h-1.5 bg-linear-to-r from-marine via-marine-clair to-ciel" />

          <div className="p-6 sm:p-9">
          {/* Logo + introduction */}
          <div className="mb-7 text-center">
            <img
              src={logoLong}
              alt="Al Bouraq Travel"
              className="mx-auto -my-5 h-32 w-auto object-contain mix-blend-multiply brightness-[1.04] contrast-[1.05]"
            />

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-marine-fonce">
              Connexion
            </h1>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Connectez-vous pour accéder à votre espace de travail.
            </p>
          </div>

          {/* Formulaire de connexion */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email */}
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Adresse email
              </label>

              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vous@albouraq.com"
                required
                disabled={isLoading}
                className="block w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-marine focus:ring-4 focus:ring-ciel/25 disabled:cursor-not-allowed disabled:bg-slate-50"
              />
            </div>

            {/* Mot de passe */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-slate-700"
                >
                  Mot de passe
                </label>
              </div>

              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Saisissez votre mot de passe"
                  required
                  disabled={isLoading}
                  className="block w-full rounded-xl border border-slate-200 bg-white px-4 py-3 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-marine focus:ring-4 focus:ring-ciel/25 disabled:cursor-not-allowed disabled:bg-slate-50"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((previous) => !previous)}
                  aria-label={
                    showPassword
                      ? 'Masquer le mot de passe'
                      : 'Afficher le mot de passe'
                  }
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex items-center px-4 text-slate-400 transition hover:text-marine focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ciel"
                >
                  {showPassword ? (
                    <FiEyeOff size={18} />
                  ) : (
                    <FiEye size={18} />
                  )}
                </button>
              </div>
            </div>

            {/* Message d'erreur */}
            {error && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
              >
                <FiAlertCircle
                  size={18}
                  className="mt-0.5 shrink-0"
                />
                <p className="leading-5">{error}</p>
              </div>
            )}

            {/* Bouton de connexion */}
            <button
              type="submit"
              disabled={isLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-marine to-marine-clair px-4 py-3.5 text-sm font-semibold text-white shadow-md shadow-marine/30 transition duration-200 hover:from-marine-fonce hover:to-marine focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ciel/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <FiLoader size={17} className="animate-spin" />
                  Connexion en cours...
                </>
              ) : (
                <>
                  Se connecter
                  <FiArrowRight size={17} />
                </>
              )}
            </button>
          </form>

          {/* Aide */}
          <div className="mt-6 border-t border-slate-100 pt-5 text-center">
            <p className="text-xs leading-5 text-slate-500">
              Un problème de connexion ?
            </p>
            <p className="mt-1 text-xs leading-5 text-slate-600">
              Contactez votre administrateur pour obtenir de l'aide.
            </p>
          </div>
          </div>
        </div>

        {/* Pied de page */}
        <footer className="mt-6 text-center">
          <p className="text-xs text-white/60">
            © {new Date().getFullYear()} Al Bouraq Travel. Tous droits réservés.
          </p>
        </footer>
      </section>
    </main>
  );
};

export default LoginPage;
