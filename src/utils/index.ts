// Small shared utilities.

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

export const formatSystemTime = (ts: number): string => {
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}.${ms}`;
};

export const formatVideoTime = (timestampMs: number): string => {
  const totalMs = Math.max(0, Math.floor(timestampMs));
  const hh = String(Math.floor(totalMs / 3_600_000)).padStart(2, '0');
  const mm = String(Math.floor((totalMs % 3_600_000) / 60_000)).padStart(2, '0');
  const ss = String(Math.floor((totalMs % 60_000) / 1_000)).padStart(2, '0');
  const ms = String(totalMs % 1_000).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
};
