import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PDF_BYTES, validPdf } from '../supabase/functions/_shared/pdf.ts';
test('PDF validation checks size, MIME and signature', () => {
  const header = new TextEncoder().encode('%PDF-');
  assert.ok(validPdf(5,'application/pdf',header));
  assert.ok(validPdf(MAX_PDF_BYTES,'application/pdf',header));
  assert.equal(validPdf(MAX_PDF_BYTES+1,'application/pdf',header),false);
  assert.equal(validPdf(5,'text/plain',header),false);
  assert.equal(validPdf(5,'application/pdf',new TextEncoder().encode('hello')),false);
  assert.equal(validPdf(4,'application/pdf',header),false);
});
