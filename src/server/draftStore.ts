import crypto from 'node:crypto';
import type { DraftRecord, ServerBlueprint } from '../shared/types';

const drafts = new Map<string, DraftRecord>();

export function saveDraft(guildId: string, prompt: string, blueprint: ServerBlueprint): DraftRecord {
  const id = `draft-${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  const record: DraftRecord = {
    id,
    guildId,
    prompt,
    blueprint: structuredClone(blueprint),
    createdAt: now,
    updatedAt: now,
  };
  drafts.set(id, record);
  return structuredClone(record);
}

export function getDraft(draftId: string): DraftRecord | null {
  const rec = drafts.get(draftId);
  return rec ? structuredClone(rec) : null;
}

export function updateDraft(draftId: string, blueprint: ServerBlueprint): DraftRecord | null {
  const rec = drafts.get(draftId);
  if (!rec) return null;
  rec.blueprint = structuredClone(blueprint);
  rec.updatedAt = new Date().toISOString();
  return structuredClone(rec);
}
