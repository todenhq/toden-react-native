// Sandbox sample documents: the server's own invented, SPECIMEN-marked images
// a tester can pick in place of capturing or uploading a real document.
// Offered only where the server says the environment is Sandbox (`/config`),
// never from the key's prefix. Mirrors the web SDK's lib/sample-documents.ts.
//
// A picked sample is downloaded to a local file and stands in for the photo.
// The file is remembered as that sample, so the upload names the sample's id
// instead of sending the bytes (services/api.ts upload) and the server stores
// its own copy. Nothing the device holds is uploaded.

import type * as ExpoFileSystem from 'expo-file-system';
import type { MediaUploadType, SampleDocument } from '../services/api-types';

export type { SampleDocument } from '../services/api-types';

/** PURE. Whether samples are offered in this server environment: Sandbox only. */
export function sampleDocumentsOffered(environment: string | null | undefined): boolean {
  // Sandbox and Development (2026-12-11), never Production.
  return environment === 'SANDBOX' || environment === 'DEVELOPMENT';
}

/** What a sample can stand in for on this screen. */
export interface SampleInput {
  type: MediaUploadType;
  /** The front of a passport: the passport page, not an ID card. */
  passport?: boolean;
  /**
   * The specific document asked for, by its key: a proof of address kind, a
   * supporting document's key (`signature` for one that can be drawn) or a
   * company document type. Only a sample the server lists as that document
   * fits; a document input that names none gets no sample.
   */
  document?: string;
  /**
   * Any of these documents, for an input that takes one of several: a company
   * document group, whose ticked documents are alternatives (2026-12-12).
   */
  documents?: readonly string[];
}

/**
 * PURE. The samples that fit this input. An ID side gets that side of that
 * kind of document. Any other input gets only the samples that ARE the
 * document it asks for (the server's `documents`), so an "Identity slip" is
 * never offered an employment letter (2026-12-11), and nothing at all when no
 * sample is that document or the server is too old to say.
 */
export function samplesForInput(samples: readonly SampleDocument[], input: SampleInput): SampleDocument[] {
  const usable = samples.filter((sample) => sample.mediaTypes.includes(input.type));
  if (input.type === 'document_front') return usable.filter((s) => s.kind === (input.passport ? 'passport' : 'id_front'));
  if (input.type === 'document_back') return usable.filter((s) => s.kind === 'id_back');
  const wanted = [...(input.document ? [input.document] : []), ...(input.documents ?? [])];
  if (wanted.length === 0) return [];
  return usable.filter((s) => wanted.some((key) => s.documents?.includes(key) === true));
}

/**
 * PURE. Which of a company document group's documents a picked sample is: the
 * first the group lists that the sample is, so the upload is filed as the
 * document it really is. Null when it is none of them.
 */
export function groupDocumentOf(sample: SampleDocument, groupDocuments: readonly string[]): string | null {
  return groupDocuments.find((key) => sample.documents?.includes(key) === true) ?? null;
}

/** The document key a sample signature is listed under. */
const SIGNATURE_DOCUMENT = 'signature';

/**
 * PURE. The document a supporting document slot asks a sample for: a slot that
 * can be signed on screen is a signature whatever the author keyed it, and any
 * other is its own key. (A draw-only slot takes strokes, so it shows no sample.)
 */
export function supportingSampleDocument(key: string, capture: string | undefined): string {
  return capture === 'draw' || capture === 'draw_or_upload' ? SIGNATURE_DOCUMENT : key;
}

/**
 * PURE. The back that goes with a picked front: the card's own back, which the
 * server names on the front (`backId`), so a front brings the same holder's
 * back. An older server names none, and then the first ID card back is used.
 */
export function backSampleFor(samples: readonly SampleDocument[], front: SampleDocument): SampleDocument | null {
  if (front.kind !== 'id_front') return null;
  const isBack = (s: SampleDocument) => s.kind === 'id_back' && s.mediaTypes.includes('document_back');
  const own = front.backId ? samples.find((s) => s.id === front.backId && isBack(s)) : undefined;
  return own ?? samples.find(isBack) ?? null;
}

/** PURE. Whether an ID type is a passport, whose sample is the passport page. */
export function isPassportIdType(idType: string | null | undefined): boolean {
  return !!idType && idType.toLowerCase().includes('passport');
}

const KEPT = 16;
const sampleIds = new Map<string, string>();

/** Remembers that the file at [uri] is the server's sample [sampleId]. */
export function rememberSampleImage(uri: string, sampleId: string): void {
  sampleIds.delete(uri);
  sampleIds.set(uri, sampleId);
  while (sampleIds.size > KEPT) {
    const oldest = sampleIds.keys().next().value;
    if (oldest === undefined) break;
    sampleIds.delete(oldest);
  }
}

/** The sample the file at [uri] is, when it is one. */
export function sampleIdOf(uri: string | null | undefined): string | undefined {
  return uri ? sampleIds.get(uri) : undefined;
}

/** Test hook: forgets every sample. */
export function resetSampleImages(): void {
  sampleIds.clear();
}

type FileSystemModule = Pick<typeof ExpoFileSystem, 'Directory' | 'File' | 'Paths'>;

/** Under the OS cache folder, so the system may clear it. */
const CACHE_FOLDER = 'toden-samples';

function loadFileSystem(): FileSystemModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-file-system') as Partial<FileSystemModule>;
    return mod?.File && mod?.Directory && mod?.Paths ? (mod as FileSystemModule) : null;
  } catch {
    return null;
  }
}

/** A picked sample, ready to stand in for a capture. */
export interface PickedSample {
  sample: SampleDocument;
  /** Its local file, already remembered as this sample. */
  uri: string;
}

/** Downloads the sample's image to a local file (once) and remembers it as the sample. */
export async function downloadSample(sample: SampleDocument, fs: FileSystemModule | null = loadFileSystem()): Promise<PickedSample> {
  if (!fs) throw new Error('file system unavailable');
  const dir = new fs.Directory(fs.Paths.cache, CACHE_FOLDER);
  const file = new fs.File(dir, `${sample.id}.jpg`);
  let uri = file.uri;
  if (!file.exists) {
    dir.create({ intermediates: true, idempotent: true });
    uri = (await fs.File.downloadFileAsync(sample.imageUrl, file, { idempotent: true })).uri;
  }
  rememberSampleImage(uri, sample.id);
  return { sample, uri };
}

/**
 * PURE. The sample's image on the server this SDK talks to ([apiBase], its
 * `/api/v1`), so it loads where the server's public address does not (a dev
 * tunnel, an emulator). Any other URL is left as it is.
 */
export function sampleImageOnServer(imageUrl: string, apiBase: string): string {
  const file = /\/api\/(?:kyc|v1)\/assets\/sample-documents\/([A-Za-z0-9._-]+)$/.exec(imageUrl)?.[1];
  return file ? `${apiBase.replace(/\/+$/, '')}/assets/sample-documents/${file}` : imageUrl;
}
