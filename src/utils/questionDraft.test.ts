import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeQuestionPayload, validateQuestionDraft } from './questionDraft';

test('validateQuestionDraft accepts complete PG question and normalizes options', () => {
  const res = validateQuestionDraft({
    subject: 'IPAS',
    type: 'pg',
    prompt: '  Apa sumber energi utama di bumi?  ',
    passage: '  Bacaan singkat  ',
    options: [
      { id: 'A', text: ' Matahari ' },
      { id: 'B', text: ' Bulan ' },
      { id: 'C', text: ' Angin ' },
      { id: 'D', text: ' Air ' },
    ],
    singleKey: 'A',
    complexKeys: [],
    rubric: '',
    maxScore: 2,
    weight: 1.5,
  });

  assert.equal(res.valid, true);
  if (res.valid) {
    assert.equal(res.payload.prompt, 'Apa sumber energi utama di bumi?');
    assert.equal(res.payload.passage, 'Bacaan singkat');
    assert.equal(res.payload.options?.[0]?.text, 'Matahari');
    assert.equal(res.payload.correctAnswer, 'A');
    assert.equal(res.payload.maxScore, 2);
    assert.equal(res.payload.weight, 1.5);
  }
});

test('validateQuestionDraft rejects incomplete PG options or empty prompt', () => {
  const missingPrompt = validateQuestionDraft({
    subject: 'Matematika',
    type: 'uraian',
    prompt: '   ',
    options: [],
    singleKey: '',
    complexKeys: [],
    maxScore: 4,
    weight: 1,
  });
  assert.equal(missingPrompt.valid, false);

  const missingOption = validateQuestionDraft({
    subject: 'IPAS',
    type: 'pg',
    prompt: 'Soal valid',
    options: [
      { id: 'A', text: 'Opsi A' },
      { id: 'B', text: '' },
      { id: 'C', text: 'Opsi C' },
      { id: 'D', text: 'Opsi D' },
    ],
    singleKey: 'A',
    complexKeys: [],
    maxScore: 1,
    weight: 1,
  });
  assert.equal(missingOption.valid, false);
});

test('serializeQuestionPayload detects actual changes deterministically', () => {
  const sig1 = serializeQuestionPayload({
    subject: 'IPAS',
    type: 'pg',
    prompt: 'Soal 1',
    correctAnswer: 'A',
    maxScore: 1,
    weight: 1,
  });
  const sig2 = serializeQuestionPayload({
    subject: 'IPAS',
    type: 'pg',
    prompt: 'Soal 1',
    correctAnswer: 'A',
    maxScore: 1,
    weight: 1,
  });
  const sig3 = serializeQuestionPayload({
    subject: 'IPAS',
    type: 'pg',
    prompt: 'Soal 1 (revisi)',
    correctAnswer: 'A',
    maxScore: 1,
    weight: 1,
  });
  assert.equal(sig1, sig2);
  assert.notEqual(sig1, sig3);
});
