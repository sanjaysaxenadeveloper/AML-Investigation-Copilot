import { DocumentChunk, KnowledgeDocument } from '../data/schema';

/**
 * Section-aware chunking producing stable deterministic chunk IDs:
 *   `${doc.doc_id}#sec#${n}` (1-indexed per document)
 */
export function chunkKnowledgeDocuments(
  docs: KnowledgeDocument[],
  maxCharsPerChunk = 950
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];

  for (const doc of docs) {
    const rawSections = doc.body
      .split(/^##\s+/m)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    let chunkSeq = 1;
    if (rawSections.length === 0) {
      chunks.push({
        chunk_id: `${doc.doc_id}#sec#1`,
        doc_id: doc.doc_id,
        doc_title: doc.title,
        source_type: doc.source_type,
        section_heading: doc.section_headings[0] || 'Overview',
        section_index: 1,
        chunk_index: 1,
        text: `${doc.title}\n${doc.body.trim()}`,
        source_url: doc.source_url,
      });
      continue;
    }

    rawSections.forEach((secBlock, secIdx) => {
      const newlinePos = secBlock.indexOf('\n');
      const heading =
        newlinePos >= 0 ? secBlock.slice(0, newlinePos).trim() : `Section ${secIdx + 1}`;
      const content = newlinePos >= 0 ? secBlock.slice(newlinePos + 1).trim() : secBlock;

      if (content.length <= maxCharsPerChunk) {
        chunks.push({
          chunk_id: `${doc.doc_id}#sec#${chunkSeq}`,
          doc_id: doc.doc_id,
          doc_title: doc.title,
          source_type: doc.source_type,
          section_heading: heading,
          section_index: secIdx + 1,
          chunk_index: chunkSeq,
          text: `[${doc.title} — ${heading}]\n${content}`,
          source_url: doc.source_url,
        });
        chunkSeq += 1;
      } else {
        // Split oversized sections on paragraph boundaries while keeping stable IDs
        const paragraphs = content.split(/\n\s*\n/);
        let buffer = '';
        for (const p of paragraphs) {
          if (buffer.length > 0 && buffer.length + p.length + 2 > maxCharsPerChunk) {
            chunks.push({
              chunk_id: `${doc.doc_id}#sec#${chunkSeq}`,
              doc_id: doc.doc_id,
              doc_title: doc.title,
              source_type: doc.source_type,
              section_heading: heading,
              section_index: secIdx + 1,
              chunk_index: chunkSeq,
              text: `[${doc.title} — ${heading}]\n${buffer.trim()}`,
              source_url: doc.source_url,
            });
            chunkSeq += 1;
            buffer = p;
          } else {
            buffer = buffer ? `${buffer}\n\n${p}` : p;
          }
        }
        if (buffer.trim().length > 0) {
          chunks.push({
            chunk_id: `${doc.doc_id}#sec#${chunkSeq}`,
            doc_id: doc.doc_id,
            doc_title: doc.title,
            source_type: doc.source_type,
            section_heading: heading,
            section_index: secIdx + 1,
            chunk_index: chunkSeq,
            text: `[${doc.title} — ${heading}]\n${buffer.trim()}`,
            source_url: doc.source_url,
          });
          chunkSeq += 1;
        }
      }
    });
  }

  return chunks;
}
