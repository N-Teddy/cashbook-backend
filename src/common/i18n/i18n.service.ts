import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ErrorCode } from '../constants/error-codes';
import { SuccessCode } from '../constants/success-codes';
import { Locale } from './locale.type';
import { en } from './locales/en';
import { fr } from './locales/fr';

const LOCALES = { en, fr } satisfies Record<string, Locale>;
export type Lang = keyof typeof LOCALES;
export const DEFAULT_LANG: Lang = 'en';
export const SUPPORTED_LANGS = Object.keys(LOCALES) as Lang[];

export type TranslationParams = Record<string, string | number | boolean>;

/** The current request's language, set by TransformResponseInterceptor around each handler. */
export const langStorage = new AsyncLocalStorage<Lang>();

export function interpolate(text: string, params?: TranslationParams): string {
  return text.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
    params && name in params ? String(params[name]) : match,
  );
}

@Injectable()
export class I18nService {
  /** Best match from Accept-Language ("fr-FR" → fr); English when absent or unsupported. */
  langOf(req: Request): Lang {
    return (req.acceptsLanguages(...SUPPORTED_LANGS) || DEFAULT_LANG) as Lang;
  }

  current(): Lang {
    return langStorage.getStore() ?? DEFAULT_LANG;
  }

  t(code: ErrorCode | SuccessCode, lang = this.current(), params?: TranslationParams): string {
    const { errors, success } = LOCALES[lang];
    const text =
      (errors as Record<string, string>)[code] ?? (success as Record<string, string>)[code] ?? code;
    return interpolate(text, params);
  }

  email(lang = this.current()): Locale['email'] {
    return LOCALES[lang].email;
  }
}
