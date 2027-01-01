import type { AnswerIn, CardDetail, CardIn, Marker, PatchedCardIn } from '../../api';

export type CardText = { title: string; content: string; explanation: string };
export interface AnswerModel {
  id: number | null;
  is_correct: boolean;
  texts: Record<string, { text: string }>;
}
export interface CardModel {
  code: string;
  category: number | null;
  level: number;
  /** The scene to illustrate (the collection's guidelines are added around it). */
  image_prompt: string;
  /** The picture it is drawn on, and who is where on it. */
  decor: number | null;
  markers: Marker[];
  texts: Record<string, CardText>;
  answers: AnswerModel[];
}

const TEXT_FIELDS = ['title', 'content', 'explanation'] as const;

function emptyTexts(langs: string[]): Record<string, CardText> {
  return Object.fromEntries(langs.map((l) => [l, { title: '', content: '', explanation: '' }]));
}

function answerTexts(langs: string[], source: Record<string, Record<string, string>> = {}) {
  return Object.fromEntries(langs.map((l) => [l, { text: source[l]?.['text'] ?? '' }]));
}

export function emptyAnswer(langs: string[]): AnswerModel {
  return { id: null, is_correct: false, texts: answerTexts(langs) };
}

/** A fresh card: one empty answer row so the form never starts answerless. */
export function emptyModel(langs: string[]): CardModel {
  return { code: '', category: null, level: 1, image_prompt: '', decor: null, markers: [], texts: emptyTexts(langs), answers: [emptyAnswer(langs)] };
}

/** What an image is drawn from. */
export type Drawing = Pick<CardModel, 'image_prompt' | 'decor' | 'markers'>;

export function drawingOf(card: CardDetail): Drawing {
  return { image_prompt: card.image_prompt ?? '', decor: card.decor ?? null, markers: card.markers ?? [] };
}

/** Only what differs in the drawing: it is saved on its own before an image. */
export function drawingPatch(base: Drawing, edited: Drawing): PatchedCardIn {
  const patch: PatchedCardIn = {};
  if (edited.image_prompt !== base.image_prompt) patch.image_prompt = edited.image_prompt;
  if (edited.decor !== base.decor) patch.decor = edited.decor;
  if (JSON.stringify(edited.markers) !== JSON.stringify(base.markers)) patch.markers = edited.markers;
  return patch;
}

export function modelFromDetail(card: CardDetail, langs: string[]): CardModel {
  const texts = emptyTexts(langs);
  for (const [lang, values] of Object.entries(card.translations ?? {})) {
    if (!texts[lang]) continue; // a language the collection no longer uses
    for (const f of TEXT_FIELDS) texts[lang][f] = values[f] ?? '';
  }
  const answers = [...card.answers]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((a) => ({ id: a.id, is_correct: a.is_correct, texts: answerTexts(langs, a.translations as never) }));
  return { code: card.code, category: card.category, level: card.level, ...drawingOf(card), texts, answers };
}

function answersPayload(answers: AnswerModel[]): AnswerIn[] {
  return answers.map((a, i) => ({
    ...(a.id !== null ? { id: a.id } : {}),
    is_correct: a.is_correct,
    sort_order: i + 1,
    translations: a.texts,
  }));
}

/** The PATCH body: only what differs from `base` (answers go as a full list). */
export function cardPatch(base: CardModel, edited: CardModel): PatchedCardIn {
  const patch: PatchedCardIn = drawingPatch(base, edited);
  if (edited.category !== base.category) patch.category_id = edited.category;
  if (edited.level !== base.level) patch.level = edited.level;
  const translations: Record<string, Record<string, string>> = {};
  for (const [lang, values] of Object.entries(edited.texts)) {
    for (const f of TEXT_FIELDS) {
      if (values[f] !== (base.texts[lang]?.[f] ?? '')) (translations[lang] ??= {})[f] = values[f];
    }
  }
  if (Object.keys(translations).length) patch.translations = translations as PatchedCardIn['translations'];
  const before = JSON.stringify(answersPayload(base.answers));
  const after = answersPayload(edited.answers);
  if (JSON.stringify(after) !== before) patch.answers = after;
  return patch;
}

/** POST body of a new card (empty texts dropped). */
export function newCardPayload(m: CardModel): CardIn {
  const translations: Record<string, Partial<CardText>> = {};
  for (const [lang, values] of Object.entries(m.texts)) {
    for (const f of TEXT_FIELDS) if (values[f].trim()) (translations[lang] ??= {})[f] = values[f];
  }
  const answers = m.answers.map((a, i) => {
    const texts: Record<string, { text: string }> = {};
    for (const [lang, v] of Object.entries(a.texts)) if (v.text.trim()) texts[lang] = v;
    return { is_correct: a.is_correct, sort_order: i + 1, translations: texts };
  });
  return {
    category_id: m.category,
    level: m.level,
    image_prompt: m.image_prompt,
    ...(m.decor === null ? {} : { decor: m.decor }),
    ...(m.markers.length ? { markers: m.markers } : {}),
    translations: translations as CardIn['translations'],
    answers,
  };
}

export function cloneModel(m: CardModel): CardModel {
  return structuredClone(m);
}

/** The full image-generation prompt: collection guidelines, the decor and where its objects are, whose left and right, the card's scene, what to avoid. */
export function fullImagePrompt(scene: string, guidelines: string, avoid: string, labels: { scene: string; avoid: string; sides: string; places: string }, decor = '', places: string[] = []): string {
  const parts: string[] = [];
  if (guidelines.trim()) parts.push(guidelines.trim());
  if (decor.trim()) parts.push(decor.trim());
  parts.push(labels.sides);
  if (places.length) parts.push(`**${labels.places}**\n\n${places.map((p) => `- ${p}`).join('\n')}`);
  if (scene.trim()) parts.push(`**${labels.scene}**\n\n${scene.trim()}`);
  if (avoid.trim()) parts.push(`**${labels.avoid}**\n\n${avoid.trim()}`);
  return parts.join('\n\n');
}
