import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import {
  languageName,
  MenuTranslateService,
  parseTranslations,
  translatePrompt,
} from './menu-translate.service';

describe('menu auto-translate', () => {
  it('names the language in the prompt and passes the texts as data', () => {
    expect(languageName('hi')).toBe('Hindi');
    const prompt = translatePrompt(['Masala Dosa'], 'hi');
    expect(prompt).toContain('Hindi');
    expect(prompt).toContain('["Masala Dosa"]');
  });

  it('reads one string per input and refuses anything else', () => {
    expect(parseTranslations('{"texts": ["मसाला डोसा", "पोहा"]}', 2)).toEqual([
      'मसाला डोसा',
      'पोहा',
    ]);
    expect(parseTranslations('```json\n{"texts": ["पोहा"]}\n```', 1)).toEqual([
      'पोहा',
    ]);
    expect(parseTranslations('{"texts": ["पोहा"]}', 2)).toBeNull();
    expect(parseTranslations('{"texts": [1]}', 1)).toBeNull();
    expect(parseTranslations('no json here', 1)).toBeNull();
  });

  it('says plainly that a key is needed when the server has none', async () => {
    const saved = { g: process.env.GEMINI_API_KEY, o: process.env.OPENAI_API_KEY };
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    const config = { get: () => undefined } as unknown as ConfigService;
    await expect(
      new MenuTranslateService(config).translate(['Poha'], 'hi'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    if (saved.g !== undefined) process.env.GEMINI_API_KEY = saved.g;
    if (saved.o !== undefined) process.env.OPENAI_API_KEY = saved.o;
  });
});
