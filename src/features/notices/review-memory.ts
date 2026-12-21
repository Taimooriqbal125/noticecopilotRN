import type { ExtractedNotice } from './extraction';

const reviews = new Map<string, ExtractedNotice>();
export function putExtraction(key: string, extraction: ExtractedNotice) { reviews.set(key, extraction); }
export function getExtraction(key: string) { return reviews.get(key); }
export function removeExtraction(key: string) { reviews.delete(key); }
