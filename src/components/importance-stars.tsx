import { Star } from 'lucide-react';
import { importanceLabel } from '@/lib/importance-level';
import type { ImportanceStars as Stars } from '@/lib/event-priority';
import './importance-levels.css';

export default function ImportanceStars({ stars, compact = false, showLabel = true, className = '' }: {
  stars: Stars; compact?: boolean; showLabel?: boolean; className?: string;
}) {
  const label = importanceLabel(stars);
  return <span className={`importance-score importance-${stars} ${compact ? 'is-compact-score' : ''} ${className}`} aria-label={`研究重要性${stars}星，满分5星，${label}；不表示涨跌概率`}>
    {compact ? <span className="importance-numeric" aria-hidden="true">★{stars}</span> : <>
      <span className="importance-icons" aria-hidden="true">{Array.from({ length: 5 }, (_, index) => <Star key={index} className={index < stars ? 'filled' : ''} fill={index < stars ? 'currentColor' : 'none'} />)}</span>
      <span className="importance-fraction" aria-hidden="true">{stars}/5</span>
    </>}
    {showLabel && <b className="importance-label" aria-hidden="true">{label}</b>}
  </span>;
}
