import { Pipe, PipeTransform, inject } from '@angular/core';

import { LanguageService } from '../../core/i18n/language.service';

/** A name given by the owner: `name` is the one the prompts say, `names` its translations. */
export interface Named {
  name: string;
  names?: Record<string, string>;
}

/** What the screens show in a language. */
export function nameIn(item: Named, lang: string): string {
  return item.names?.[lang] || item.name;
}

/**
 * The change when `text` is typed as its name in `lang`: the translation, or the name
 * itself in the collection's reference language. Nothing when it is what was shown.
 */
export function renamed(item: Named, lang: string, reference: string, text: string): Partial<Named> {
  if (text === nameIn(item, lang)) return {};
  return lang === reference && !item.names?.[lang] ? { name: text } : { names: { ...item.names, [lang]: text } };
}

/** `{{ shape | ownName }}`, in the language of the screen; not pure: it follows a change of language. */
@Pipe({ name: 'ownName', standalone: true, pure: false })
export class OwnNamePipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(item: Named): string {
    return nameIn(item, this.language.activeLang());
  }
}
