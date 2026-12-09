import { useState, type FormEvent } from 'react';
import { getPlatform, STATUSES } from '../catalog.ts';
import type { Game } from '../types.ts';
import { useCover } from '../useCover.ts';
import { Cover } from './Cover.tsx';
import { Icon } from './Icon.tsx';
import { Sheet } from './Sheet.tsx';

interface GameDetailProps {
  game: Game;
  /** Everyone who has a game now, offered while typing. */
  borrowers: string[];
  onUpdate: (game: Game) => void;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}

const formatDate = (time: number) =>
  new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const Description = ({ text }: { text: string }) => {
  const [open, setOpen] = useState(false);
  const long = text.length > 180;
  return (
    <section className="description">
      <p className={long && !open ? 'clamped' : undefined}>{text}</p>
      {long && (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </section>
  );
};

export const GameDetail = ({ game, borrowers, onUpdate, onEdit, onDelete, onClose }: GameDetailProps) => {
  const url = useCover(game.coverId);
  const [lending, setLending] = useState(false);
  const [name, setName] = useState('');

  const lend = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onUpdate({ ...game, loan: { to: name.trim(), since: Date.now() } });
    setLending(false);
    setName('');
  };

  return (
    <Sheet title={game.title} onClose={onClose}>
      <div className="detail-top">
        <div className="detail-cover">
          <Cover url={url} title={game.title} platform={game.platform} />
        </div>
        <dl className="facts">
          <dt>Platform</dt>
          <dd>{getPlatform(game.platform).label}</dd>
          <dt>Genre</dt>
          <dd>{game.genres.join(', ') || 'Not set'}</dd>
        </dl>
      </div>

      {game.description && <Description text={game.description} />}

      <section className="block">
        <h3>Status</h3>
        <div className="segmented" role="group" aria-label="Status">
          {STATUSES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={game.status === s.id}
              onClick={() => onUpdate({ ...game, status: s.id })}
            >
              {s.label}
            </button>
          ))}
        </div>
      </section>

      <section className="block">
        <h3>Lending</h3>
        {game.loan ? (
          <div className="loan">
            <p>
              <strong>{game.loan.to}</strong> has had it since {formatDate(game.loan.since)}
            </p>
            <button type="button" className="button" onClick={() => onUpdate({ ...game, loan: null })}>
              <Icon name="check" size={18} /> Returned
            </button>
          </div>
        ) : lending ? (
          <form className="lend-form" onSubmit={lend}>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Who has it?"
              aria-label="Lent to"
              list="borrowers"
              autoFocus
            />
            <datalist id="borrowers">
              {borrowers.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
            <button type="submit" className="button primary" disabled={!name.trim()}>
              Lend
            </button>
          </form>
        ) : (
          <button type="button" className="button" onClick={() => setLending(true)}>
            <Icon name="lend" size={18} /> Lend this game
          </button>
        )}
      </section>

      <div className="detail-actions">
        <button type="button" className="button" onClick={onEdit}>
          <Icon name="edit" size={18} /> Edit
        </button>
        <button type="button" className="button danger" onClick={onDelete}>
          Delete
        </button>
      </div>
    </Sheet>
  );
};
