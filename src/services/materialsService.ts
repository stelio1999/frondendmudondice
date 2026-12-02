import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

export interface Material {
  id: string;
  title: string;
  subject: string | null;
  file_type: string;
  created_at: string;
  extracted_text: string | null;
}

export interface Chunk {
  docId: string;
  title: string;
  subject: string | null;
  text: string;
}

export interface Retrieval {
  chunks: Chunk[];
  matchedKeywords: string[];
  relevant: boolean;
}

const NO_SUBJECT = 'Sem disciplina definida';

const STOP = new Set(
  (
    'a o as os um uma uns umas de do da dos das em no na nos nas por para com sem sobre entre ate ao aos que qual quais ' +
    'como quando onde porque e ou mas se nao sim ser estar ter ha foi sao era eu tu me te nos voce voces meu minha ' +
    'seu sua este esta isto esse essa isso aquele aquela mais menos muito pouco tambem ja ainda so tudo todo toda ' +
    'quero preciso gostaria pode podes consegue faz fazer faca fazes gera gerar gere cria criar crie da dar da-me ' +
    'dizer diz explica explicar explique mostra mostrar resume resumir resumo exame exames teste testes prova provas ' +
    'quiz exercicio exercicios questao questoes pergunta perguntas aula aulas tema assunto materia disciplina ' +
    'cadeira capitulo conteudo material documento documentos favor porfavor ola bom boa dia tarde noite'
  ).split(' ')
);

export const normalize = (text: string): string =>
  text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const stem = (word: string): string => {
  if (word.length >= 6) return word.slice(0, 5);
  if (word.length >= 4 && word.endsWith('s')) return word.slice(0, -1);
  return word;
};

export const tokenize = (text: string): string[] =>
  normalize(text)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map(stem);

export const keywordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2 && !STOP.has(normalize(w)));

export const loadMaterials = async (token: string): Promise<Material[]> => {
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data, error } = await client
    .from('documents')
    .select('id, title, subject, file_type, created_at, extracted_text')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) throw new Error(error.message);
  return (data || []) as Material[];
};

const subjectOf = (m: Material) => m.subject?.trim() || NO_SUBJECT;

export const topTerms = (text: string, limit = 6): string[] => {
  const counts = new Map<string, { form: string; n: number }>();
  for (const raw of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length < 5) continue;
    const key = stem(normalize(raw));
    if (STOP.has(normalize(raw))) continue;
    const entry = counts.get(key);
    if (entry) entry.n++;
    else counts.set(key, { form: raw, n: 1 });
  }
  return [...counts.values()]
    .filter((e) => e.n >= 2)
    .sort((a, b) => b.n - a.n)
    .slice(0, limit)
    .map((e) => e.form);
};

export const subjectNames = (materials: Material[]): string[] => {
  const names = new Set<string>();
  for (const m of materials) if (m.subject?.trim()) names.add(m.subject.trim());
  return [...names];
};

export const describeCatalog = (materials: Material[]): string => {
  if (materials.length === 0) return 'Ainda não há nenhum documento carregado na plataforma.';

  const bySubject = new Map<string, Material[]>();
  for (const m of materials) {
    const key = subjectOf(m);
    bySubject.set(key, [...(bySubject.get(key) || []), m]);
  }

  const declared = subjectNames(materials).length;
  const lines: string[] = [
    `Total de documentos: ${materials.length}`,
    `Disciplinas registadas: ${declared}${bySubject.has(NO_SUBJECT) ? ` (mais ${bySubject.get(NO_SUBJECT)!.length} documento(s) sem disciplina definida)` : ''}`,
    '',
  ];

  for (const [subject, docs] of bySubject) {
    lines.push(`## ${subject} (${docs.length} documento${docs.length > 1 ? 's' : ''})`);
    for (const d of docs.slice(0, 25)) {
      const date = new Date(d.created_at).toISOString().slice(0, 10);
      const text = d.extracted_text?.trim() || '';
      const topics = text ? topTerms(text).join(', ') : '';
      lines.push(
        `- "${d.title}" (carregado em ${date})` +
          (topics ? ` | temas frequentes: ${topics}` : text ? '' : ' | sem texto legível')
      );
    }
  }
  return lines.join('\n');
};

export const chunkMaterial = (m: Material, size = 900): Chunk[] => {
  const text = (m.extracted_text || '').replace(/\r/g, '').trim();
  if (!text) return [];

  const pieces = text.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const chunks: Chunk[] = [];
  let current = '';

  for (const piece of pieces) {
    if (current.length + piece.length > size && current) {
      chunks.push({ docId: m.id, title: m.title, subject: m.subject, text: current });
      current = '';
    }
    current += (current ? '\n' : '') + piece;
  }
  if (current) chunks.push({ docId: m.id, title: m.title, subject: m.subject, text: current });
  return chunks;
};

export const retrieve = (
  materials: Material[],
  keywords: string[],
  subject: string | null,
  budget = 14000
): Retrieval => {
  const wanted = subject ? normalize(subject) : '';
  const scoped = wanted
    ? materials.filter((m) => normalize(m.subject || '').includes(wanted) || normalize(m.title).includes(wanted))
    : materials;
  const pool = scoped.length > 0 ? scoped : materials;

  const terms = [...new Set(keywords.flatMap((k) => tokenize(k)))];
  const allChunks = pool.flatMap((m) => chunkMaterial(m));

  if (terms.length === 0) {
    const perDoc = new Map<string, number>();
    const picked: Chunk[] = [];
    let used = 0;
    for (const c of allChunks) {
      const n = perDoc.get(c.docId) || 0;
      if (n >= 4 || used + c.text.length > budget) continue;
      perDoc.set(c.docId, n + 1);
      picked.push(c);
      used += c.text.length;
    }
    return { chunks: picked, matchedKeywords: [], relevant: picked.length > 0 };
  }

  const chunkTokens = allChunks.map((c) => tokenize(c.text));
  const df = new Map<string, number>();
  const occurrences = new Map<string, number>();
  for (const term of terms) {
    df.set(term, chunkTokens.filter((tokens) => tokens.includes(term)).length);
    occurrences.set(term, chunkTokens.reduce((sum, tokens) => sum + tokens.filter((x) => x === term).length, 0));
  }

  const titleHits = new Set<string>();
  for (const m of pool) {
    const head = new Set(tokenize(`${m.title} ${m.subject || ''}`));
    for (const term of terms) if (head.has(term)) titleHits.add(term);
  }

  const matched = terms.filter((t) => titleHits.has(t) || (occurrences.get(t) || 0) >= 3);
  const relevant = matched.length > 0;

  const N = allChunks.length || 1;
  const scored = allChunks.map((chunk, i) => {
    const headTokens = new Set(tokenize(`${chunk.title} ${chunk.subject || ''}`));
    let score = 0;
    for (const term of terms) {
      const tf = chunkTokens[i].filter((t) => t === term).length;
      const idf = Math.log(1 + N / (1 + (df.get(term) || 0)));
      score += idf * ((tf * 2.2) / (tf + 1.2));
      if (headTokens.has(term)) score += idf * 1.5;
    }
    return { chunk, score };
  });

  const picked: Chunk[] = [];
  let used = 0;
  for (const { chunk, score } of scored.sort((a, b) => b.score - a.score)) {
    if (score <= 0) break;
    if (used + chunk.text.length > budget) continue;
    picked.push(chunk);
    used += chunk.text.length;
  }

  return { chunks: picked, matchedKeywords: matched, relevant: relevant && picked.length > 0 };
};

export const formatChunks = (chunks: Chunk[]): string => {
  const byDoc = new Map<string, Chunk[]>();
  for (const c of chunks) byDoc.set(c.docId, [...(byDoc.get(c.docId) || []), c]);
  return [...byDoc.values()]
    .map((group) => {
      const head = `### Fonte: ${group[0].title}${group[0].subject ? ` (${group[0].subject})` : ''}`;
      return `${head}\n${group.map((c) => c.text).join('\n---\n')}`;
    })
    .join('\n\n');
};
