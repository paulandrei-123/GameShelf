import type { Candidate } from '../lookup.ts';

interface CandidatesProps {
  results: Candidate[];
  chosen?: string;
  onChoose: (candidate: Candidate) => void;
}

export const Candidates = ({ results, chosen, onChoose }: CandidatesProps) => (
  <div className="candidates" role="group" aria-label="Matching games">
    {results.map((c) => (
      <button
        key={c.page}
        type="button"
        aria-pressed={chosen === undefined ? undefined : chosen === c.page}
        onClick={() => onChoose(c)}
      >
        {c.image ? <img src={c.image.url} alt="" /> : <span className="no-image">No cover</span>}
        <span>{c.title}</span>
        <small>{c.description}</small>
      </button>
    ))}
  </div>
);
