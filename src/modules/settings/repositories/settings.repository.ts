import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
} from '@nestjs/common';
import Database = require('better-sqlite3');
import { dirname } from 'node:path';
import { mkdirSync } from 'node:fs';
import type { Settings } from '../interfaces/settings.interface';
import { SETTINGS_DATABASE_PATH } from '../providers/settings-database-path.provider';

interface SettingsRow {
  holyrics_connection_mode: string;
  holyrics_host: string;
  holyrics_port: number | null;
  holyrics_api_key: string | null;
  holyrics_api_token: string | null;
  language: string;
  microphone: string | null;
  speech_engine: string;
  vosk_model_path: string | null;
  speech_auto_start: number;
  voice_activation_word: string | null;
  updated_at: string;
}

@Injectable()
export class SettingsRepository implements OnModuleDestroy {
  private readonly logger = new Logger(SettingsRepository.name);
  private readonly database: Database.Database;

  constructor(
    @Inject(SETTINGS_DATABASE_PATH) databasePath: string,
  ) {
    if (databasePath !== ':memory:') {
      mkdirSync(dirname(databasePath), { recursive: true });
    }

    this.database = new Database(databasePath);
    this.initialize();

    this.logger.log(`Configurações locais carregadas de ${databasePath}`);
  }

  find(): Settings {
    const row = this.database
      .prepare(
        `
          SELECT
            holyrics_connection_mode,
            holyrics_host,
            holyrics_port,
            holyrics_api_key,
            holyrics_api_token,
            language,
            microphone,
            speech_engine,
            vosk_model_path,
            speech_auto_start,
            voice_activation_word,
            updated_at
          FROM settings
          WHERE id = 1
        `,
      )
      .get() as SettingsRow;

    return this.mapRow(row);
  }

  save(settings: Omit<Settings, 'updatedAt'>): Settings {
    const updatedAt = new Date().toISOString();

    this.database
      .prepare(
        `
          UPDATE settings
          SET
            holyrics_connection_mode = @holyricsConnectionMode,
            holyrics_host = @holyricsHost,
            holyrics_port = @holyricsPort,
            holyrics_api_key = @holyricsApiKey,
            holyrics_api_token = @holyricsApiToken,
            language = @language,
            microphone = @microphone,
            speech_engine = @speechEngine,
            vosk_model_path = @voskModelPath,
            speech_auto_start = @speechAutoStart,
            voice_activation_word = @voiceActivationWord,
            updated_at = @updatedAt
          WHERE id = 1
        `,
      )
      .run({
        ...settings,
        speechAutoStart: Number(settings.speechAutoStart),
        updatedAt,
      });

    return this.find();
  }

  /** Fica fora de `Settings`: muda durante o culto, não pelo formulário. */
  findBibleVersionId(): string | null {
    const row = this.database
      .prepare('SELECT bible_version_id FROM settings WHERE id = 1')
      .get() as { bible_version_id: string | null };

    return row.bible_version_id;
  }

  saveBibleVersionId(versionId: string): void {
    this.database
      .prepare('UPDATE settings SET bible_version_id = ? WHERE id = 1')
      .run(versionId);
  }

  /** `null` enquanto ninguém escolheu quais versões mostrar. */
  findBibleVisibleVersionIds(): string[] | null {
    const row = this.database
      .prepare('SELECT bible_visible_versions FROM settings WHERE id = 1')
      .get() as { bible_visible_versions: string | null };

    return row.bible_visible_versions
      ? (JSON.parse(row.bible_visible_versions) as string[])
      : null;
  }

  saveBibleVisibleVersionIds(versionIds: string[]): void {
    this.database
      .prepare('UPDATE settings SET bible_visible_versions = ? WHERE id = 1')
      .run(JSON.stringify(versionIds));
  }

  onModuleDestroy(): void {
    this.database.close();
  }

  private initialize(): void {
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        holyrics_connection_mode TEXT NOT NULL DEFAULT 'local',
        holyrics_host TEXT NOT NULL,
        holyrics_port INTEGER,
        holyrics_api_key TEXT,
        holyrics_api_token TEXT,
        language TEXT NOT NULL,
        microphone TEXT,
        speech_engine TEXT NOT NULL DEFAULT 'vosk',
        vosk_model_path TEXT,
        speech_auto_start INTEGER NOT NULL DEFAULT 0,
        voice_command_mode TEXT NOT NULL DEFAULT 'conservative',
        voice_activation_word TEXT DEFAULT 'sistema',
        bible_version_id TEXT,
        bible_visible_versions TEXT,
        updated_at TEXT NOT NULL
      );
    `);

    this.migrateConnectionModeColumn();
    this.migrateApiKeyColumn();
    this.migrateApiTokenColumn();
    this.migrateSpeechAutoStartColumn();
    this.migrateVoiceCommandModeColumn();
    this.migrateVoiceActivationWordColumn();
    this.migrateSpeechEngineColumn();
    this.migrateBibleVersionColumn();
    this.migrateBibleVisibleVersionsColumn();

    this.database
      .prepare(
        `
          INSERT OR IGNORE INTO settings (
            id,
            holyrics_connection_mode,
            holyrics_host,
            holyrics_port,
            holyrics_api_key,
            holyrics_api_token,
            language,
            microphone,
            vosk_model_path,
            speech_auto_start,
            voice_activation_word,
            updated_at
          ) VALUES (1, 'local', '', NULL, NULL, NULL, 'pt-BR', NULL, NULL, 0, 'sistema', @updatedAt)
        `,
      )
      .run({ updatedAt: new Date().toISOString() });
  }

  private mapRow(row: SettingsRow): Settings {
    return {
      holyricsConnectionMode:
        row.holyrics_connection_mode === 'web' ? 'web' : 'local',
      holyricsHost: row.holyrics_host,
      holyricsPort: row.holyrics_port,
      holyricsApiKey: row.holyrics_api_key,
      holyricsApiToken: row.holyrics_api_token,
      language: row.language,
      microphone: row.microphone,
      speechEngine:
        row.speech_engine === 'nemotron' || row.speech_engine === 'whisper'
          ? row.speech_engine
          : 'vosk',
      voskModelPath: row.vosk_model_path,
      speechAutoStart: Boolean(row.speech_auto_start),
      voiceActivationWord: row.voice_activation_word,
      updatedAt: row.updated_at,
    };
  }

  private migrateConnectionModeColumn(): void {
    const columns = this.database
      .prepare('PRAGMA table_info(settings)')
      .all() as Array<{ name: string }>;

    if (!columns.some(({ name }) => name === 'holyrics_connection_mode')) {
      this.database.exec(
        "ALTER TABLE settings ADD COLUMN holyrics_connection_mode TEXT NOT NULL DEFAULT 'local'",
      );
    }
  }

  private migrateApiKeyColumn(): void {
    const columns = this.database
      .prepare('PRAGMA table_info(settings)')
      .all() as Array<{ name: string }>;

    if (!columns.some(({ name }) => name === 'holyrics_api_key')) {
      this.database.exec(
        'ALTER TABLE settings ADD COLUMN holyrics_api_key TEXT',
      );
    }
  }

  private migrateApiTokenColumn(): void {
    const columns = this.database
      .prepare('PRAGMA table_info(settings)')
      .all() as Array<{ name: string }>;

    if (!columns.some(({ name }) => name === 'holyrics_api_token')) {
      this.database.exec(
        'ALTER TABLE settings ADD COLUMN holyrics_api_token TEXT',
      );
    }
  }

  private migrateSpeechAutoStartColumn(): void {
    const columns = this.database
      .prepare('PRAGMA table_info(settings)')
      .all() as Array<{ name: string }>;

    if (!columns.some(({ name }) => name === 'speech_auto_start')) {
      this.database.exec(
        'ALTER TABLE settings ADD COLUMN speech_auto_start INTEGER NOT NULL DEFAULT 0',
      );
    }
  }

  private migrateVoiceCommandModeColumn(): void {
    const columns = this.database
      .prepare('PRAGMA table_info(settings)')
      .all() as Array<{ name: string }>;

    if (!columns.some(({ name }) => name === 'voice_command_mode')) {
      this.database.exec(
        "ALTER TABLE settings ADD COLUMN voice_command_mode TEXT NOT NULL DEFAULT 'conservative'",
      );
    }
  }

  private migrateVoiceActivationWordColumn(): void {
    const columns = this.database
      .prepare('PRAGMA table_info(settings)')
      .all() as Array<{ name: string }>;

    if (!columns.some(({ name }) => name === 'voice_activation_word')) {
      this.database.exec(
        "ALTER TABLE settings ADD COLUMN voice_activation_word TEXT DEFAULT 'sistema'",
      );
    }
  }

  private migrateSpeechEngineColumn(): void {
    const columns = this.database
      .prepare('PRAGMA table_info(settings)')
      .all() as Array<{ name: string }>;

    if (!columns.some(({ name }) => name === 'speech_engine')) {
      this.database.exec(
        "ALTER TABLE settings ADD COLUMN speech_engine TEXT NOT NULL DEFAULT 'vosk'",
      );
    }
  }

  private migrateBibleVersionColumn(): void {
    const columns = this.database
      .prepare('PRAGMA table_info(settings)')
      .all() as Array<{ name: string }>;

    if (!columns.some(({ name }) => name === 'bible_version_id')) {
      this.database.exec(
        'ALTER TABLE settings ADD COLUMN bible_version_id TEXT',
      );
    }
  }

  private migrateBibleVisibleVersionsColumn(): void {
    const columns = this.database
      .prepare('PRAGMA table_info(settings)')
      .all() as Array<{ name: string }>;

    if (!columns.some(({ name }) => name === 'bible_visible_versions')) {
      this.database.exec(
        'ALTER TABLE settings ADD COLUMN bible_visible_versions TEXT',
      );
    }
  }
}
