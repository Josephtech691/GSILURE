import { useNotifs } from '../../contexts/NotifContext';

export default function OfflineBanner() {
  const { isOnline } = useNotifs();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 px-4 py-2.5 text-center text-sm font-medium bg-amber-500 text-white">
      📶 Hors connexion — rien n'est enregistré tant que la connexion n'est pas rétablie.
    </div>
  );
}
