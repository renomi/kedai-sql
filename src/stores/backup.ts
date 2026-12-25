import { cleanDrafts, draftActions, getDraftsSnapshot, saveDrafts } from './drafts'
import { cleanProgress, getProgressSnapshot, type Progress, progressActions, saveProgress } from './progress'
import { isRecord } from './storage'

/** Portable backup payload; device-specific settings are excluded. */
type Backup = {
  exportedAt: Date
  progress: Progress
  drafts: Record<string, string>
}

/**
 * Backup format header. Readers may keep backups for years, so bump `version` on breaking schema
 * changes and keep support for older versions.
 */
const MARK = { app: 'kedai-sql', version: 1 }

/** Serializes the reader's progress and drafts into a backup JSON string. */
export function writeBackup(): string {
  const backup: Backup = { exportedAt: new Date(), progress: getProgressSnapshot(), drafts: getDraftsSnapshot() }

  return JSON.stringify({ ...MARK, ...backup }, null, 2)
}

/** Parses and sanitizes a backup string without mutating stores; returns `undefined` if invalid. */
export function readBackup(text: string): Backup | undefined {
  try {
    const file: unknown = JSON.parse(text)
    if (!isRecord(file) || file.app !== MARK.app || file.version !== MARK.version) return undefined

    const exportedAt = new Date(String(file.exportedAt))
    if (Number.isNaN(exportedAt.getTime()) || !isRecord(file.progress) || !isRecord(file.drafts)) return undefined

    return { exportedAt, progress: cleanProgress(file.progress), ...cleanDrafts(file) }
  } catch {
    return undefined
  }
}

/**
 * Restores progress and drafts into the stores. Returns `false` if persistence fails (in-memory
 * state still reflects the backup for the current session).
 */
export function restoreBackup({ progress, drafts }: Backup): boolean {
  progressActions.replaceProgress(progress)
  draftActions.replaceDrafts(drafts)

  // Save drafts first: shorter drafts can free storage quota so a previously rejected progress write succeeds.
  const hasSavedDrafts = saveDrafts()

  return saveProgress() && hasSavedDrafts
}
