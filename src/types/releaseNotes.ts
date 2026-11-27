export interface ReleaseNoteEntry {
  version: string;
  date?: string;
  summary?: string;
  changed: string[];
  added: string[];
}
