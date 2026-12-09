import { statusLabel } from '../catalog.ts';
import type { Game } from '../types.ts';
import { useCover } from '../useCover.ts';
import { Cover } from './Cover.tsx';

export const GameCard = ({ game, onOpen }: { game: Game; onOpen: (id: string) => void }) => {
  const url = useCover(game.coverId);
  return (
    <button type="button" className="card" onClick={() => onOpen(game.id)}>
      <Cover url={url} title={game.title} platform={game.platform} />
      <span className="card-title">{game.title}</span>
      {game.loan ? (
        <span className="card-meta lent">Lent to {game.loan.to}</span>
      ) : (
        <span className="card-meta">{statusLabel(game.status)}</span>
      )}
    </button>
  );
};
