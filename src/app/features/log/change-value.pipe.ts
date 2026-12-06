import { Pipe, PipeTransform } from '@angular/core';

const MAX = 160;

/** Compact display of a change-log value (JSON), long texts truncated. */
@Pipe({ name: 'changeValue', standalone: true })
export class ChangeValuePipe implements PipeTransform {
  transform(value: unknown): string {
    if (value === null || value === undefined || value === '') return '—';
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    return text.length > MAX ? `${text.slice(0, MAX)}…` : text;
  }
}
