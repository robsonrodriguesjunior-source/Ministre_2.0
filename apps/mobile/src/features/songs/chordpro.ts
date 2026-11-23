// Cifra no formato ChordPro: "[G]Como um rio que [D]desce o monte", "{c: Refrão}".
// Aqui ficam a leitura da cifra, a troca de tom e a conversão de "acordes em cima da letra".

/** Um pedaço da linha: o acorde (se houver) e o texto que vem logo depois dele. */
export type Piece = { chord: string | null; text: string };

/** Palavra inteira (não quebra no meio), com os acordes que caem dentro dela. */
export type Word = Piece[];

export type Line =
  | { kind: 'lyric'; words: Word[]; hasChords: boolean; plain: string }
  | { kind: 'section'; label: string }
  | { kind: 'blank' };

export type Sheet = { title: string | null; key: string | null; artist: string | null; lines: Line[] };

const NOTES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const INDEX: Record<string, number> = {
  C: 0, 'B#': 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4, 'E#': 5, F: 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11,
};

/** Os 12 tons como aparecem nos botões (o mais comum de cada um). */
export const KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

// Tons que se escrevem com bemol (F, Bb, Eb…; e os menores Dm, Gm, Cm…).
const FLAT_MAJOR = new Set([5, 10, 3, 8, 1, 6]);
const FLAT_MINOR = new Set([2, 7, 0, 5, 10, 3]);

// O resto do acorde pode ter parênteses com barra dentro, como A7(4/9).
const CHORD_RE = /^([A-G](?:#|b)?)((?:\([^)\s]*\)|[^/\s(])*)(?:\/([A-G](?:#|b)?))?$/;
const SECTION_NAMES: Record<string, string> = {
  soc: 'Refrão', start_of_chorus: 'Refrão',
  sov: 'Verso', start_of_verse: 'Verso',
  sob: 'Ponte', start_of_bridge: 'Ponte',
};

export type Accidental = 'sharp' | 'flat';

function noteIndex(note: string): number | null {
  return INDEX[note] ?? null;
}

/** Sustenido ou bemol para escrever as notas num tom (ex.: F → bemol, E → sustenido). */
export function accidentalFor(key: string): Accidental {
  const m = /^([A-G](?:#|b)?)(m?)/.exec(key);
  if (!m) return 'sharp';
  const i = noteIndex(m[1]);
  if (i === null) return 'sharp';
  if (m[1].endsWith('b')) return 'flat';
  if (m[1].endsWith('#')) return 'sharp';
  return usualAccidental(i, !!m[2]);
}

/** Como o músico costuma escrever o tom: Bb (não A#), F# (não Gb), Eb (não D#)… */
function usualAccidental(index: number, minor: boolean): Accidental {
  return (minor ? FLAT_MINOR : FLAT_MAJOR).has(index) ? 'flat' : 'sharp';
}

function shiftNote(note: string, semitones: number, accidental: Accidental): string {
  const i = noteIndex(note);
  if (i === null) return note;
  const j = (((i + semitones) % 12) + 12) % 12;
  return (accidental === 'flat' ? NOTES_FLAT : NOTES_SHARP)[j];
}

/** É um acorde? (G, F#m7, Bb/D, C9sus4…) */
export function isChord(token: string): boolean {
  const m = CHORD_RE.exec(token);
  if (!m) return false;
  // O resto do acorde só pode ter números, m, maj, sus, dim, aug, add, +, -, º, °, (, ), parênteses e vírgulas.
  const rest = m[2].replace(/\(([0-9]|b|#|\+|-|\/|,|M|maj|add|sus|dim|aug)*\)/g, '');
  return /^(m|maj|min|sus|dim|aug|add|M|[0-9]|\+|-|º|°|\(|\)|,|b|#)*$/.test(rest);
}

/** Troca o tom de um acorde. Se não for acorde (ex.: "x2"), devolve como está. */
export function transposeChord(chord: string, semitones: number, accidental: Accidental): string {
  const m = CHORD_RE.exec(chord.trim());
  if (!m || semitones % 12 === 0) return chord;
  const [, root, rest, bass] = m;
  return shiftNote(root, semitones, accidental) + rest + (bass ? `/${shiftNote(bass, semitones, accidental)}` : '');
}

/** Troca o tom de um tom (ex.: "G" + 2 = "A"; "Em" + 1 = "Fm"). */
export function transposeKey(key: string, semitones: number, accidental?: Accidental): string {
  const m = /^([A-G](?:#|b)?)(m?)$/.exec(key);
  const i = m ? noteIndex(m[1]) : null;
  if (!m || i === null) return key;
  const target = (((i + semitones) % 12) + 12) % 12;
  return shiftNote(m[1], semitones, accidental ?? usualAccidental(target, !!m[2])) + m[2];
}

/** Quantos semitons do tom `from` até o tom `to` (0 a 11). */
export function semitonesBetween(from: string, to: string): number {
  const a = noteIndex(/^[A-G](?:#|b)?/.exec(from)?.[0] ?? '');
  const b = noteIndex(/^[A-G](?:#|b)?/.exec(to)?.[0] ?? '');
  if (a === null || b === null) return 0;
  return (((b - a) % 12) + 12) % 12;
}

/** Divide os pedaços em palavras: a quebra de linha só acontece entre palavras. */
function toWords(pieces: Piece[]): Word[] {
  const words: Word[] = [];
  let current: Word = [];
  for (const piece of pieces) {
    const parts = piece.text.split(/(\s+)/);
    let chord = piece.chord;
    parts.forEach((part, i) => {
      if (/^\s+$/.test(part)) {
        if (current.length) words.push(current);
        current = [];
        return;
      }
      if (part === '' && !(i === 0 && chord)) return;
      current.push({ chord, text: part });
      chord = null;
    });
  }
  if (current.length) words.push(current);
  return words;
}

/**
 * Lê a cifra. `semitones` troca o tom; `accidental` escolhe sustenido ou bemol nas notas novas.
 */
export function parseChordPro(source: string, semitones = 0, accidental: Accidental = 'sharp'): Sheet {
  const sheet: Sheet = { title: null, key: null, artist: null, lines: [] };

  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const directive = /^\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}$/i.exec(line.trim());
    if (directive) {
      const name = directive[1].toLowerCase();
      const value = directive[2] ?? '';
      if (name === 'title' || name === 't') sheet.title = value;
      else if (name === 'key') sheet.key = value;
      else if (name === 'artist' || name === 'subtitle' || name === 'st') sheet.artist = value;
      else if (['c', 'comment', 'ci', 'comment_italic', 'cb', 'comment_box'].includes(name) && value) {
        sheet.lines.push({ kind: 'section', label: value });
      } else if (SECTION_NAMES[name]) {
        sheet.lines.push({ kind: 'section', label: value || SECTION_NAMES[name] });
      }
      continue; // fim de seção e diretivas desconhecidas não aparecem
    }
    if (line.trim() === '') {
      if (sheet.lines.length && sheet.lines[sheet.lines.length - 1].kind !== 'blank') sheet.lines.push({ kind: 'blank' });
      continue;
    }

    const pieces: Piece[] = [];
    const re = /\[([^\]]*)\]/g;
    let last = 0;
    let chord: string | null = null;
    let match: RegExpExecArray | null;
    while ((match = re.exec(line))) {
      if (match.index > last || chord !== null) pieces.push({ chord, text: line.slice(last, match.index) });
      chord = transposeChord(match[1].trim(), semitones, accidental);
      last = match.index + match[0].length;
    }
    pieces.push({ chord, text: line.slice(last) });
    const clean = pieces.filter((p) => p.chord !== null || p.text !== '');

    sheet.lines.push({
      kind: 'lyric',
      words: toWords(clean),
      hasChords: clean.some((p) => p.chord),
      plain: clean.map((p) => p.text).join('').replace(/\s+/g, ' ').trim(),
    });
  }

  while (sheet.lines.length && sheet.lines[sheet.lines.length - 1].kind === 'blank') sheet.lines.pop();
  return sheet;
}

/** A linha tem só acordes? (ex.: "G      D/F#   Em") */
function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((t) => isChord(t) || /^\(?x\d+\)?$/i.test(t) || t === '|');
}

type SectionHit = { label: string; chords: string | null };

function capitalize(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * "Refrão:", "[Refrão]", "REFRÃO", "[Primeira Parte]" viram {c: …}.
 * No site de cifra a introdução vem com os acordes na mesma linha: "[Intro] E  B  C#m".
 */
function sectionLabel(line: string): SectionHit | null {
  const plain = /^\s*\[?\s*((?:(?:primeira|segunda|terceira|quarta|quinta)\s+)?(?:intro|introdução|verso|estrofe|parte|pré-refrão|pre-refrão|pré refrão|refrão|refrao|coro|ponte|final|solo|interlúdio|interludio))\b([^\]:]*)\]?\s*:?\s*$/i.exec(line);
  if (plain) return { label: capitalize(plain[1] + plain[2]), chords: null };

  const bracket = /^\s*\[([^\]]{1,30})\]\s*(.*)$/.exec(line);
  if (!bracket) return null;
  const inner = bracket[1].trim();
  const rest = bracket[2].trim();
  if (isChord(inner) || !/^[A-Za-zÀ-ÿ0-9\sºª-]+$/.test(inner) || !/[A-Za-zÀ-ÿ]{3}/.test(inner)) return null;
  if (rest && !isChordLine(rest)) return null;
  return { label: capitalize(inner), chords: rest || null };
}

/**
 * Converte cifra no formato "acordes em cima da letra" (como nos sites de cifra) para ChordPro.
 * Cada acorde entra na letra de baixo na mesma coluna em que estava.
 */
export function chordsOverLyricsToChordPro(source: string): string {
  const lines = source.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  const out: string[] = [];
  const onlyChords = (line: string) => line.trim().split(/\s+/).map((c) => `[${c}]`).join(' ');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\s+$/, '');
    const section = sectionLabel(line);
    if (section) {
      out.push(`{c: ${section.label}}`);
      if (section.chords) out.push(onlyChords(section.chords));
      continue;
    }
    if (!isChordLine(line)) {
      out.push(line);
      continue;
    }

    // Acordes e as colunas onde começam.
    const chords: { col: number; chord: string }[] = [];
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line))) chords.push({ col: m.index, chord: m[0] });

    const next = lines[i + 1]?.replace(/\s+$/, '') ?? '';
    if (!next.trim() || isChordLine(next) || sectionLabel(next)) {
      out.push(onlyChords(line)); // linha só de acordes (introdução, solo)
      continue;
    }

    let lyric = next.padEnd(Math.max(...chords.map((c) => c.col)), ' ');
    for (const { col, chord } of [...chords].reverse()) {
      // Acorde em cima do espaço antes de uma palavra: vai para o começo da palavra.
      const at = lyric[col] === ' ' && /\S/.test(lyric[col + 1] ?? '') ? col + 1 : col;
      lyric = `${lyric.slice(0, at)}[${chord}]${lyric.slice(at)}`;
    }
    out.push(lyric.replace(/\s+$/, ''));
    i++; // a letra já foi usada
  }

  return out.join('\n');
}

/** Parece cifra "acordes em cima da letra" (e não ChordPro)? */
export function looksLikeChordsOverLyrics(source: string): boolean {
  if (/\[[A-G][^\]]*\]/.test(source)) return false;
  return source.split('\n').some((l) => l.trim() && isChordLine(l));
}

/** Escreve o tom como nos botões do Ministre (C, C#, D, Eb…), com "m" se for menor. */
function normalizeKey(note: string, minor: boolean): string | null {
  const i = noteIndex(note);
  return i === null ? null : KEYS[i] + (minor ? 'm' : '');
}

/** Separa "C#m" em nota "C#" e menor = true (para os botões do tom). */
export function splitKey(key: string): { note: string; minor: boolean } {
  const minor = /m$/.test(key);
  return { note: minor ? key.slice(0, -1) : key, minor };
}

// Acordes de cada tom: grau (semitons a partir da tônica) → maior (M), menor (m) ou diminuto (d).
const MAJOR_DEGREES: Record<number, string> = { 0: 'M', 2: 'm', 4: 'm', 5: 'M', 7: 'M', 9: 'm', 11: 'd' };
const MINOR_DEGREES: Record<number, string> = { 0: 'm', 2: 'd', 3: 'M', 5: 'm', 7: 'M', 8: 'M', 10: 'M' };

/** Descobre o tom pelos acordes da cifra (os que mais combinam, valendo mais o primeiro e o último). */
export function guessKey(chordpro: string): string | null {
  const found: { root: number; quality: string }[] = [];
  const re = /\[([^\]]+)\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(chordpro))) {
    const token = m[1].trim();
    const c = CHORD_RE.exec(token);
    if (!c || !isChord(token)) continue;
    const root = noteIndex(c[1]);
    if (root === null) continue;
    const quality = /dim|º|°/.test(c[2]) ? 'd' : /^m(?!aj)/.test(c[2]) ? 'm' : 'M';
    found.push({ root, quality });
  }
  if (!found.length) return null;

  let best: { score: number; key: string } | null = null;
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const minor of [false, true]) {
      const degrees = minor ? MINOR_DEGREES : MAJOR_DEGREES;
      const tonicQuality = minor ? 'm' : 'M';
      let score = 0;
      for (const { root, quality } of found) {
        const degree = (root - tonic + 12) % 12;
        const want = degrees[degree];
        // No tom menor o quinto grau aparece maior ou menor (E ou Em em Am).
        const ok = want === quality || (minor && degree === 7 && quality === 'm');
        score += want === undefined ? -1 : ok ? 1 : 0.25;
      }
      const first = found[0];
      const last = found[found.length - 1];
      if (first.root === tonic && first.quality === tonicQuality) score += 3;
      if (last.root === tonic && last.quality === tonicQuality) score += 3;
      if (!minor) score += 0.01; // empate: fica no maior
      if (!best || score > best.score) best = { score, key: normalizeKey(NOTES_SHARP[tonic], minor)! };
    }
  }
  return best?.key ?? null;
}

export type ImportedCifra = {
  chordpro: string;
  key: string | null;
  keyFrom: 'tom' | 'acordes' | null;
  title: string | null;
  artist: string | null;
};

const NOISE = [
  /^\s*(afinação|capotraste|capo)\b/i,
  /composição de|essa informação está errada|nos avise/i,
  /^\s*(cifra club|exibir cifra|cifra\s*:|favoritar|imprimir|auto ?rolagem|tutorial|simplificar|ver mais|versões|dicionário de acordes)/i,
];
const TAB_HEADER = /^\s*\[\s*tab\b/i;
const TAB_LINE = /^\s*[A-Ga-g][#b]?\s*\|.*-/;
const TOM_LINE = /^\s*[Tt][Oo][Mm]\s*:\s*([A-G](?:#|b)?)(m(?!aj))?/;
const SHAPE = /forma dos acordes no tom de\s*([A-G](?:#|b)?)(m(?!aj))?/i;

/**
 * Lê uma cifra colada (do Cifra Club ou outro site): tira o que não é música,
 * converte para ChordPro e descobre o tom ("Tom: G" na cifra ou pelos acordes).
 */
export function importCifra(source: string): ImportedCifra {
  let lines = source.replace(/\r\n?/g, '\n').replace(/ /g, ' ').split('\n');

  // Tom escrito na cifra. Com capotraste, vale o tom da forma dos acordes (que é o que está escrito).
  let key: string | null = null;
  let tomAt = -1;
  lines.forEach((l, i) => {
    const shape = SHAPE.exec(l);
    if (shape) key = normalizeKey(shape[1], !!shape[2]);
    const tom = TOM_LINE.exec(l);
    if (tom && tomAt < 0) {
      tomAt = i;
      if (!key) key = normalizeKey(tom[1], !!tom[2]);
    }
  });
  if (!key) {
    const directive = /\{\s*key\s*:\s*([A-G](?:#|b)?)(m(?!aj))?/i.exec(source);
    if (directive) key = normalizeKey(directive[1], !!directive[2]);
  }
  const fromText = key !== null;

  // Nome e artista: as linhas de texto antes do "Tom:", no começo da cifra.
  let title: string | null = null;
  let artist: string | null = null;
  if (tomAt >= 0) {
    const before = lines.slice(0, tomAt).map((l) => l.trim()).filter(Boolean);
    if (before.length <= 3 && before.every((l) => !isChordLine(l) && !sectionLabel(l))) {
      title = before[0] ?? null;
      artist = before[1] ?? null;
      lines = lines.slice(tomAt + 1);
    }
  }

  // Tira tablaturas, a linha do tom e os textos do site.
  const kept: string[] = [];
  let inTab = false;
  for (const l of lines) {
    if (TAB_HEADER.test(l)) {
      inTab = true;
      continue;
    }
    if (TAB_LINE.test(l)) continue;
    if (inTab) {
      if (!l.trim()) continue;
      inTab = false;
    }
    if (TOM_LINE.test(l) || SHAPE.test(l) || NOISE.some((r) => r.test(l))) continue;
    kept.push(l.replace(/\s+$/, ''));
  }
  const body = kept.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');

  const chordpro = looksLikeChordsOverLyrics(body) ? chordsOverLyricsToChordPro(body) : body;
  if (!key) key = guessKey(chordpro);
  return { chordpro, key, keyFrom: fromText ? 'tom' : key ? 'acordes' : null, title, artist };
}
