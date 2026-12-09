import { GENRES, getPlatform, PLATFORMS, STATUSES } from '../catalog.ts';
import type { Filters } from '../filters.ts';
import type { Game } from '../types.ts';

interface OverviewProps {
  games: Game[];
  onFilter: (filters: Partial<Filters>) => void;
  onOpen: (id: string) => void;
}

interface BarsProps {
  title: string;
  rows: Array<{ id: string; label: string; count: number }>;
  onSelect: (id: string) => void;
}

const Bars = ({ title, rows, onSelect }: BarsProps) => {
  const shown = rows.filter((r) => r.count > 0);
  const max = Math.max(...shown.map((r) => r.count), 1);
  if (shown.length === 0) return null;
  return (
    <section className="overview-block">
      <h2>{title}</h2>
      {shown.map((r) => (
        <button key={r.id} type="button" className="bar-row" onClick={() => onSelect(r.id)}>
          <span className="bar-label">{r.label}</span>
          <span className="bar-track">
            <span className="bar" style={{ width: `${(r.count / max) * 100}%` }} />
          </span>
          <span className="bar-count">{r.count}</span>
        </button>
      ))}
    </section>
  );
};

export const Overview = ({ games, onFilter, onOpen }: OverviewProps) => {
  const count = (test: (g: Game) => boolean) => games.filter(test).length;
  const byCount = (a: { count: number }, b: { count: number }) => b.count - a.count;
  const lent = games.filter((g) => g.loan).sort((a, b) => a.loan!.to.localeCompare(b.loan!.to));

  return (
    <main className="overview">
      <p className="total">
        <strong>{games.length}</strong> {games.length === 1 ? 'game' : 'games'}
      </p>

      {lent.length > 0 && (
        <section className="overview-block">
          <h2>Lent out</h2>
          {lent.map((g) => (
            <button key={g.id} type="button" className="lent-row" onClick={() => onOpen(g.id)}>
              <strong>{g.loan!.to}</strong>
              <span>
                {g.title} · {getPlatform(g.platform).label}
              </span>
            </button>
          ))}
        </section>
      )}

      <Bars
        title="Status"
        rows={STATUSES.map((s) => ({ ...s, count: count((g) => g.status === s.id) }))}
        onSelect={(status) => onFilter({ status })}
      />
      <Bars
        title="Platforms"
        rows={PLATFORMS.map((p) => ({ id: p.id, label: p.label, count: count((g) => g.platform === p.id) })).sort(byCount)}
        onSelect={(platform) => onFilter({ platform })}
      />
      <Bars
        title="Genres"
        rows={GENRES.map((id) => ({ id, label: id, count: count((g) => g.genres.includes(id)) })).sort(byCount)}
        onSelect={(genre) => onFilter({ genre })}
      />
    </main>
  );
};
