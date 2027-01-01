def chunk_text(text, size, overlap=0):
    if isinstance(size, bool) or not isinstance(size, int) or size < 1:
        raise ValueError("size must be a positive integer")
    if isinstance(overlap, bool) or not isinstance(overlap, int) or not 0 <= overlap < size:
        raise ValueError("overlap must be an integer from 0 to size - 1")
    words = text.split()
    chunks = []
    start = 0
    while start < len(words):
        end = min(start + size, len(words))
        chunks.append({"text": " ".join(words[start:end]), "start": start, "end": end})
        if end == len(words):
            break
        start += size - overlap
    return chunks
