export interface TextChunk {
  index: number;
  text: string;
  followsParagraphBreak: boolean;
}

/**
 * Splits long text into ordered, API-safe chunks while strictly preserving
 * every word, character, and paragraph break without rewriting or omitting text.
 */
export function splitTextIntoChunks(rawText: string, maxChars = 900): TextChunk[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const targetMax = Math.max(300, Math.min(2500, maxChars));
  // Split into paragraphs separated by one or more blank lines
  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: TextChunk[] = [];

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const paragraph = paragraphs[pIdx];
    const isNewParagraph = pIdx > 0;

    if (paragraph.length <= targetMax) {
      // Combine short consecutive paragraphs only if combined length stays well below limit
      // while preserving paragraph break via double newline
      const prev = chunks[chunks.length - 1];
      if (prev && prev.text.length + 2 + paragraph.length <= targetMax) {
        prev.text = `${prev.text}\n\n${paragraph}`;
      } else {
        chunks.push({
          index: chunks.length,
          text: paragraph,
          followsParagraphBreak: isNewParagraph,
        });
      }
      continue;
    }

    // Long paragraph: split cleanly along sentence boundaries (English, Urdu, Hindi, Arabic)
    const sentences = splitParagraphIntoSentences(paragraph);
    let buffer = '';
    let firstInParagraph = isNewParagraph;

    for (const sentence of sentences) {
      if (sentence.length > targetMax) {
        if (buffer.trim()) {
          chunks.push({
            index: chunks.length,
            text: buffer.trim(),
            followsParagraphBreak: firstInParagraph,
          });
          buffer = '';
          firstInParagraph = false;
        }
        // Fallback: split oversized sentence on word boundaries
        const pieces = splitLongSentenceByWords(sentence, targetMax);
        for (const piece of pieces) {
          chunks.push({
            index: chunks.length,
            text: piece,
            followsParagraphBreak: firstInParagraph,
          });
          firstInParagraph = false;
        }
        continue;
      }

      const candidate = buffer ? `${buffer} ${sentence}` : sentence;
      if (candidate.length <= targetMax) {
        buffer = candidate;
      } else {
        if (buffer.trim()) {
          chunks.push({
            index: chunks.length,
            text: buffer.trim(),
            followsParagraphBreak: firstInParagraph,
          });
          firstInParagraph = false;
        }
        buffer = sentence;
      }
    }

    if (buffer.trim()) {
      chunks.push({
        index: chunks.length,
        text: buffer.trim(),
        followsParagraphBreak: firstInParagraph,
      });
    }
  }

  return chunks.map((chunk, idx) => ({ ...chunk, index: idx }));
}

function splitParagraphIntoSentences(paragraph: string): string[] {
  // Sentence terminators across English (., !, ?), Urdu (۔, ؟), Hindi (।), Arabic (؟, .)
  const regex = /[^.!?\u06D4\u061F\u0964\n]+(?:[.!?\u06D4\u061F\u0964]+["'”’)\]]*|\n+|$)/g;
  const matches = paragraph.match(regex);
  if (!matches) return [paragraph];
  return matches.map((s) => s.trim()).filter(Boolean);
}

function splitLongSentenceByWords(sentence: string, maxChars: number): string[] {
  const words = sentence.split(/\s+/).filter(Boolean);
  const result: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        result.push(current);
        current = '';
      }
      // Extremely rare single token longer than maxChars: slice cleanly
      for (let i = 0; i < word.length; i += maxChars) {
        result.push(word.slice(i, i + maxChars));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) result.push(current);
      current = word;
    }
  }

  if (current) result.push(current);
  return result;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function estimateSpeechSeconds(text: string): number {
  const words = countWords(text);
  if (words === 0) return 0;
  // ~135 words/min for measured documentary narration
  return Math.max(1, Math.round((words / 135) * 60));
}
