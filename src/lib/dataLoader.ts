import type { Part5Item, Part7Item, VocabItem } from '../types';

export interface ToeicDataset {
  vocab: VocabItem[];
  part5: Part5Item[];
  part7: Part7Item[];
}

function buildDataUrl(filename: string): string {
  const rawBase = import.meta.env.BASE_URL || '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${normalizedBase}data/${filename}`;
}

async function fetchJson<T>(filename: string): Promise<T> {
  const url = buildDataUrl(filename);
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`無法載入教材 ${filename}（HTTP ${response.status}）`);
  }
  return (await response.json()) as T;
}

export async function loadAllDatasets(): Promise<ToeicDataset> {
  const [vocab, part5, part7] = await Promise.all([
    fetchJson<VocabItem[]>('vocab.json'),
    fetchJson<Part5Item[]>('part5.json'),
    fetchJson<Part7Item[]>('part7.json'),
  ]);
  return { vocab, part5, part7 };
}
