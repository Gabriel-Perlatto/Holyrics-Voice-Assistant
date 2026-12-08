import type { ScreenTextStatus } from '../../holyrics/interfaces/screen-text.interface';
import type { SpeechEngine } from '../../speech/interfaces/speech.interface';
import { RealtimeEventType } from '../enums/realtime-event-type.enum';
import type { CommandIdentification } from '../../command/interfaces/command.interface';
import type { HolyricsConnectionMode } from '../../settings/interfaces/settings.interface';

export interface HolyricsConnectedPayload {
  connected: true;
  authenticated: true;
  version: string;
  checkedAt: string;
}

export interface HolyricsDisconnectedPayload {
  connected: false;
  authenticated: false;
  reason: string;
  checkedAt: string;
}

export interface BibleChangedPayload {
  book: string;
  chapter: number;
  verse: number;
  version: string;
  versionId: string;
  /** `holyrics`: escolhido no próprio Holyrics. */
  source: 'voice' | 'manual' | 'holyrics';
  delivery: 'holyrics' | 'local-only' | 'failed';
  deliveredToHolyrics: boolean;
}

export interface BibleVersionChangedPayload {
  versionId: string;
  version: string;
  source: 'voice' | 'manual';
  delivery: 'holyrics' | 'local-only' | 'failed' | 'next-passage';
}

export interface BibleVersionsUpdatedPayload {
  versionIds: string[];
}

export interface SettingsUpdatedPayload {
  speechEngine: SpeechEngine;
  holyricsConfigured: boolean;
  holyricsConnectionMode: HolyricsConnectionMode;
  holyricsApiKeyConfigured: boolean;
  holyricsApiTokenConfigured: boolean;
  language: string;
  microphoneConfigured: boolean;
  voskModelConfigured: boolean;
  speechAutoStart: boolean;
  voiceActivationWord: string | null;
  updatedAt: string;
}

export interface SystemErrorPayload {
  source: string;
  message: string;
}

export interface SpeechStartedPayload {
  provider: SpeechEngine;
  model: string;
  microphone: string;
}

export interface SpeechStoppedPayload {
  provider: SpeechEngine;
  reason: 'requested' | 'capture-error' | 'shutdown';
}

export interface TranscriptionReceivedPayload {
  text: string;
  final: boolean;
  provider: SpeechEngine;
  receivedAt: string;
}

export interface RealtimeEventPayloadMap {
  [RealtimeEventType.HOLYRICS_CONNECTED]: HolyricsConnectedPayload;
  [RealtimeEventType.HOLYRICS_DISCONNECTED]: HolyricsDisconnectedPayload;
  [RealtimeEventType.BIBLE_CHANGED]: BibleChangedPayload;
  [RealtimeEventType.SCREEN_TEXT_CHANGED]: ScreenTextStatus;
  [RealtimeEventType.BIBLE_VERSION_CHANGED]: BibleVersionChangedPayload;
  [RealtimeEventType.BIBLE_VERSIONS_UPDATED]: BibleVersionsUpdatedPayload;
  [RealtimeEventType.SETTINGS_UPDATED]: SettingsUpdatedPayload;
  [RealtimeEventType.SYSTEM_ERROR]: SystemErrorPayload;
  [RealtimeEventType.TRANSCRIPTION_RECEIVED]: TranscriptionReceivedPayload;
  [RealtimeEventType.COMMAND_IDENTIFIED]: CommandIdentification;
  [RealtimeEventType.COMMAND_EXECUTED]: Record<string, never>;
  [RealtimeEventType.SPEECH_STARTED]: SpeechStartedPayload;
  [RealtimeEventType.SPEECH_STOPPED]: SpeechStoppedPayload;
  [RealtimeEventType.SONG_CHANGED]: Record<string, never>;
}

export interface RealtimeEvent<
  T extends RealtimeEventType = RealtimeEventType,
> {
  type: T;
  payload: RealtimeEventPayloadMap[T];
  occurredAt: string;
}
