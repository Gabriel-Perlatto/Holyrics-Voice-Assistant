import type { SettingsService } from '../../settings/services/settings.service';

/** SettingsService mínimo para testes que envolvem versões da Bíblia. */
export const createVersionSettings = (saved: string | null = null) => {
  let versionId = saved;

  return {
    getSettings: () => ({ language: 'pt-BR' }),
    getBibleVersionId: () => versionId,
    saveBibleVersionId: (value: string) => {
      versionId = value;
    },
  } as unknown as SettingsService;
};
