// Turns numbers and lists into the words shown on screen.

/** 'HH:MM' for seconds counted from any midnight, before or after it. */
export function clock(secs) {
  const inDay = ((secs % 86400) + 86400) % 86400;
  return [Math.floor(inDay / 3600), Math.floor(inDay / 60) % 60]
    .map((n) => String(n).padStart(2, '0')).join(':');
}

/** A wide uncertainty means a modelled time, which is marked as approximate. */
export const isEstimate = ({ live, uncertainty }) => live && uncertainty > 60;

export function lateness({ expected, secs }) {
  const minutes = Math.round((expected - secs) / 60);
  if (!minutes) return 'on time';
  return `${Math.abs(minutes)} min ${minutes > 0 ? 'late' : 'early'}`;
}

/** Straight-line distances, rounded so they don't look more exact than they are. */
export function rounded(distance) {
  if (distance >= 1000) return `about ${(distance / 1000).toFixed(1)} km`;
  const step = distance < 100 ? 10 : 50;
  return `about ${Math.max(step, Math.round(distance / step) * step)} m`;
}

export const shortList = (items) => items.slice(0, 6).join(', ') + (items.length > 6 ? ` +${items.length - 6}` : '');

/** Where the buses from a stop go, from the list of places they head to. */
export function towards(all) {
  if (!all.length) return 'End of the line';
  const more = all.length > 2 ? ` +${all.length - 2} more` : '';
  return `Towards ${all.slice(0, 2).join(', ')}${more}`;
}
