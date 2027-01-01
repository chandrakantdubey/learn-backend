export function chunkText(text, { size, overlap = 0 } = {}) {
  if (!Number.isInteger(size) || size < 1) throw new RangeError('size must be a positive integer');
  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= size) throw new RangeError('overlap must be an integer from 0 to size - 1');
  const words = text.split(/\s+/).filter(Boolean);
  const chunks = [];
  for (let start = 0; start < words.length; start += size - overlap) {
    const end = Math.min(start + size, words.length);
    chunks.push({ text: words.slice(start, end).join(' '), start, end });
    if (end === words.length) break;
  }
  return chunks;
}
