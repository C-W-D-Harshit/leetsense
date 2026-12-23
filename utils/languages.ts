interface EngineLanguageDefinition {
  label: string;
  fileExtension: string;
  editorLanguages: readonly string[];
  completionTriggers: readonly string[];
}

export const ENGINE_LANGUAGES = {
  python3: {
    label: 'Python',
    fileExtension: 'py',
    editorLanguages: ['python3', 'python'],
    completionTriggers: ['.'],
  },
  cpp: {
    label: 'C++',
    fileExtension: 'cpp',
    editorLanguages: ['cpp'],
    completionTriggers: ['.', '>', ':'],
  },
  java: {
    label: 'Java',
    fileExtension: 'java',
    editorLanguages: ['java'],
    completionTriggers: ['.', ':'],
  },
} as const satisfies Record<string, EngineLanguageDefinition>;

export type EngineLanguageId = keyof typeof ENGINE_LANGUAGES;
export type LanguageId =
  (typeof ENGINE_LANGUAGES)[EngineLanguageId]['editorLanguages'][number];

export const ENGINE_LANGUAGE_IDS = Object.keys(
  ENGINE_LANGUAGES,
) as EngineLanguageId[];
export const LANGUAGE_IDS: readonly LanguageId[] = ENGINE_LANGUAGE_IDS.flatMap(
  (id) => ENGINE_LANGUAGES[id].editorLanguages,
);

const engineLanguageByEditorLanguage = Object.fromEntries(
  ENGINE_LANGUAGE_IDS.flatMap((id) =>
    ENGINE_LANGUAGES[id].editorLanguages.map((language) => [language, id]),
  ),
) as Record<LanguageId, EngineLanguageId>;

export function engineLanguageFor(language: LanguageId): EngineLanguageId {
  return engineLanguageByEditorLanguage[language];
}

export function isLanguageId(value: unknown): value is LanguageId {
  return LANGUAGE_IDS.includes(value as LanguageId);
}

export function isEngineLanguageId(value: unknown): value is EngineLanguageId {
  return ENGINE_LANGUAGE_IDS.includes(value as EngineLanguageId);
}
