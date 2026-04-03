/**
 * knowledgeBase.js — Local document storage and retrieval (no external vector DB needed)
 * Stores parsed documents in electron-store; retrieves relevant chunks via TF-IDF similarity.
 */

const Store = require('electron-store');
const path = require('path');

const kbStore = new Store({ name: 'knowledge-base' });

// ─── Document Parsing ────────────────────────────────────────────────────────

async function parseDocument(filePath, buffer) {
  const ext = path.extname(filePath).toLowerCase();
  try {
    if (ext === '.pdf') {
      const pdfParse = require('pdf-parse');
      const data = await pdfParse(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer));
      return data.text;
    } else if (ext === '.docx' || ext === '.doc') {
      const mammoth = require('mammoth');
      const result = await mammoth.extractRawText({ buffer: Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer) });
      return result.value;
    } else if (ext === '.txt') {
      return buffer.toString('utf-8');
    }
    return '';
  } catch (e) {
    console.error('Parse error:', e.message);
    return '';
  }
}

// ─── Chunking ────────────────────────────────────────────────────────────────

function chunkText(text, chunkSize = 600, overlap = 100) {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks = [];
  let i = 0;
  while (i < words.length) {
    chunks.push(words.slice(i, i + chunkSize).join(' '));
    i += chunkSize - overlap;
  }
  return chunks;
}

// ─── TF-IDF Similarity ───────────────────────────────────────────────────────

function tokenize(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
}

function tfIdfScore(query, chunk) {
  const qTokens = new Set(tokenize(query));
  const cTokens = tokenize(chunk);
  if (!cTokens.length) return 0;
  let score = 0;
  for (const token of qTokens) {
    const tf = cTokens.filter(t => t === token).length / cTokens.length;
    if (tf > 0) score += tf;
  }
  return score;
}

// ─── Public API ──────────────────────────────────────────────────────────────

async function addDocument(name, content) {
  try {
    let text = '';
    if (typeof content === 'string' && content.startsWith('data:')) {
      // It's a file path, not content
      return { error: 'Use readFileBuffer then addDocumentBuffer' };
    }
    text = typeof content === 'string' ? content : content.toString('utf-8');
    const chunks = chunkText(text);
    const docs = kbStore.get('docs', {});
    docs[name] = { name, chunks, addedAt: Date.now(), preview: text.slice(0, 200) };
    kbStore.set('docs', docs);
    return { success: true, chunks: chunks.length };
  } catch (e) {
    return { error: e.message };
  }
}

async function addDocumentFromBuffer(name, buffer, filePath) {
  const text = await parseDocument(filePath || name, buffer);
  if (!text) return { error: 'Could not parse document' };
  return addDocument(name, text);
}

async function queryKnowledgeBase(query, topK = 4) {
  const docs = kbStore.get('docs', {});
  const allChunks = [];
  for (const doc of Object.values(docs)) {
    for (const chunk of doc.chunks) {
      allChunks.push({ chunk, docName: doc.name });
    }
  }
  if (!allChunks.length) return '';

  const scored = allChunks
    .map(c => ({ ...c, score: tfIdfScore(query, c.chunk) }))
    .filter(c => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  if (!scored.length) return '';
  return scored.map(c => `[From: ${c.docName}]\n${c.chunk}`).join('\n\n---\n\n');
}

function listDocuments() {
  const docs = kbStore.get('docs', {});
  return Object.values(docs).map(d => ({
    name: d.name,
    chunks: d.chunks?.length || 0,
    addedAt: d.addedAt,
    preview: d.preview || ''
  }));
}

function removeDocument(name) {
  const docs = kbStore.get('docs', {});
  delete docs[name];
  kbStore.set('docs', docs);
  return { success: true };
}

module.exports = { addDocument, addDocumentFromBuffer, queryKnowledgeBase, listDocuments, removeDocument };
