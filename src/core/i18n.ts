import i18next from 'i18next';
import Backend from 'i18next-fs-backend';
import path from 'path';

export class I18nManager {
  private initialized = false;

  public async init(): Promise<void> {
    if (this.initialized) return;

    await i18next.use(Backend).init({
      lng: process.env.DEFAULT_LANGUAGE || 'en',
      fallbackLng: 'en',
      ns: ['common', 'games', 'plugins', 'errors'],
      defaultNS: 'common',
      backend: {
        loadPath: path.join(process.cwd(), 'locales', '{{lng}}', '{{ns}}.json'),
      },
      interpolation: {
        escapeValue: false,
      },
    });

    this.initialized = true;
  }

  public t(key: string, options?: Record<string, unknown>): string {
    return i18next.t(key, options);
  }

  public changeLanguage(lng: string): Promise<void> {
    return i18next.changeLanguage(lng);
  }

  public get currentLanguage(): string {
    return i18next.language;
  }

  public get languages(): string[] {
    return i18next.languages;
  }
}
