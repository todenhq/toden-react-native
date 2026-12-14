import { readFileSync } from 'fs';
import { join } from 'path';

import { createVerificationApi } from '../services/api';
import { groupDocumentOf, resetSampleImages, samplesForInput, type SampleDocument } from '../lib/sampleDocuments';

// ─── Company documents: "Use a sample document" ──────────────────────────────
//
// The company document step offered no sample (user, 2026-12-12: "business
// document does not have sample data?"). The open group's card now offers the
// server's sample company pages that are one of the group's documents, pinned
// above "Protected by" with StepFooter as the other document steps are. The
// web SDK's company-document-samples.test.tsx and Flutter's
// company_document_samples_test pin the same.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

const page = (id: string, documents: string[]): SampleDocument => ({
  id, kind: 'business_document', label: id, mediaTypes: ['business_document'], documents, imageUrl: `https://api.test/${id}.jpg`, width: 900, height: 1273,
});
const MEMBERS = page('sample_register_of_members', ['shareholder_register']);
const CERTIFICATE = page('sample_certificate_of_incorporation', ['incorporation_certificate', 'business_registration']);
const BILL: SampleDocument = { ...page('sample_utility_bill', ['utility_bill']), kind: 'proof_of_address', mediaTypes: ['proof_of_address', 'supporting_document'] };
const ALL = [MEMBERS, CERTIFICATE, BILL];

afterEach(() => resetSampleImages());

describe('the samples for a company document group', () => {
  const ids = (documents: string[]) => samplesForInput(ALL, { type: 'business_document', documents }).map((s) => s.id);

  it('are the company pages that are any of the group\'s documents', () => {
    expect(ids(['ubo_declaration', 'shareholder_register'])).toEqual(['sample_register_of_members']);
    expect(ids(['registry_extract', 'business_registration'])).toEqual(['sample_certificate_of_incorporation']);
  });

  it('are none when no page fits the group, or in Production, where the list is empty', () => {
    expect(ids(['financial_statements'])).toEqual([]);
    // A proof of address sample is never a company document.
    expect(ids(['utility_bill'])).toEqual([]);
    expect(samplesForInput([], { type: 'business_document', documents: ['shareholder_register'] })).toEqual([]);
  });

  it('files a picked page as the group\'s document it is', () => {
    expect(groupDocumentOf(CERTIFICATE, ['registry_extract', 'business_registration', 'incorporation_certificate'])).toBe('business_registration');
    expect(groupDocumentOf(CERTIFICATE, ['memart'])).toBeNull();
  });
});

describe('the open group\'s card', () => {
  const panel = read('screens/business-documents/GroupPanel.tsx');

  it('pins the action above "Protected by", filtered to the group, only while it holds no file', () => {
    const offer = panel.slice(panel.indexOf('{!uploaded && !pending ? ('));
    expect(offer).toMatch(/^\{!uploaded && !pending \? \(\s*<StepFooter>\s*<SampleDocumentAction/);
    expect(offer).toContain("input={{ type: 'business_document', documents: group.types.map((type) => type.key) }}");
    expect(offer).toContain('void docs.takeSample(group, picked)');
  });

  it('attaches a pick as the group\'s upload by its id, never re-encoded, filed as its document, and reads its people', () => {
    const upload = read('screens/business-documents/useGroupUpload.ts');
    expect(upload).toContain('const finalUri = isPdf || sample ? uri : await compressDocumentImage(uri)');
    expect(upload).toContain('sample ? { sampleId: sample.id } : { capture }');
    expect(upload).toContain('type: sample?.type ?? slot.group.types[0]!.key,');
    expect(upload).toContain('groupDocumentOf(sample, group.types.map((x) => x.key))');
    // The same path as a picked file, so its people are read as any upload's.
    const attach = upload.slice(upload.indexOf('const attach = useCallback('), upload.indexOf('const pickers ='));
    expect(attach).toContain('readPeople(slot.group, mediaId);');
  });

  it('sends a company page by its id to /upload/sample as a company document', async () => {
    const realFetch = globalThis.fetch;
    const fetchMock = jest.fn(async () => new Response(JSON.stringify({ mediaId: 'med_sample', sampleId: MEMBERS.id }), { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    try {
      const api = createVerificationApi('https://api.test', 'pk_test_x', { sessionId: () => 'sess_1' });
      const mediaId = await api.upload({ uri: 'file:///cache/toden-samples/sample_register_of_members.jpg', type: 'image/jpeg', name: 'm.jpg' }, 'business_document', { sampleId: MEMBERS.id });
      expect(mediaId).toBe('med_sample');
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe('https://api.test/api/v1/upload/sample');
      expect(JSON.parse(String(init.body))).toMatchObject({ sampleId: 'sample_register_of_members', type: 'business_document' });
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
