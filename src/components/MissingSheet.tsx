import { getPlatform } from '../catalog.ts';
import type { Game } from '../types.ts';
import { Sheet } from './Sheet.tsx';

interface MissingSheetProps {
  /** Games without a description. */
  games: Game[];
  /** Why the last search found nothing, by game id. */
  reasons: Record<string, string>;
  describing: { done: number; total: number } | null;
  onFindAll: () => void;
  onChoose: (id: string) => void;
  onClose: () => void;
}

export const MissingSheet = ({ games, reasons, describing, onFindAll, onChoose, onClose }: MissingSheetProps) => (
  <Sheet
    title="Without a description"
    onClose={onClose}
    footer={
      games.length > 0 && (
        <button type="button" className="button primary wide" onClick={onFindAll} disabled={describing !== null}>
          {describing ? `Looking up ${describing.done + 1} of ${describing.total}…` : `Find all ${games.length} automatically`}
        </button>
      )
    }
  >
    {games.length === 0 ? (
      <p>Every game has a description.</p>
    ) : (
      <>
        <p className="hint">
          Special editions and collections often have no Wikipedia page of their own. Tap a game to choose the right
          one yourself.
        </p>
        <div className="missing">
          {games.map((g) => (
            <button key={g.id} type="button" onClick={() => onChoose(g.id)}>
              <strong>{g.title}</strong>
              <span>
                {getPlatform(g.platform).label}
                {reasons[g.id] && ` · ${reasons[g.id]}`}
              </span>
            </button>
          ))}
        </div>
      </>
    )}
  </Sheet>
);
