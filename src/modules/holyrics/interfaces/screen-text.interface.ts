export interface ScreenText {
  reference: string | null;
  text: string;
  version: string | null;
}

export interface ScreenTextStatus {
  /** `false` quando o Plugin Holyrics não está respondendo. */
  available: boolean;
  content: ScreenText | null;
}
