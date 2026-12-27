import { cleanRichDoc, richPlainText, type RichDoc } from './rich-text';
import { cleanBlocks } from './content-rules';

const ok = (raw: unknown, max = 1000): RichDoc => {
  const r = cleanRichDoc(raw, max);
  if ('problem' in r) throw new Error(r.problem);
  return r.doc;
};
const problem = (raw: unknown, max = 1000) => {
  const r = cleanRichDoc(raw, max);
  return 'problem' in r ? r.problem : null;
};

describe('cleanRichDoc', () => {
  it('keeps formatting it knows and drops what it does not', () => {
    expect(
      ok([
        {
          type: 'paragraph',
          align: 'center',
          spans: [
            {
              text: 'Rich',
              marks: ['italic', 'bold', 'blink'],
              color: 'gold',
              style: 'x',
            },
            { text: ' plain', color: 'red' },
          ],
          onclick: 'alert(1)',
        },
      ]),
    ).toEqual([
      {
        type: 'paragraph',
        align: 'center',
        spans: [
          { text: 'Rich', marks: ['bold', 'italic'], color: 'gold' },
          { text: ' plain' },
        ],
      },
    ]);
  });

  it('merges neighbouring runs that look the same and trims the edges', () => {
    expect(
      ok([
        {
          type: 'heading',
          level: 4,
          spans: [
            { text: '  Eid ', marks: ['bold'] },
            { text: 'gifts  ', marks: ['bold'] },
          ],
        },
      ]),
    ).toEqual([
      {
        type: 'heading',
        level: 2,
        spans: [{ text: 'Eid gifts', marks: ['bold'] }],
      },
    ]);
  });

  it('allows site paths and https links only', () => {
    const link = (href: string) => [
      { type: 'paragraph', spans: [{ text: 'go', href }] },
    ];
    expect(ok(link('/shop'))[0]).toEqual({
      type: 'paragraph',
      spans: [{ text: 'go', href: '/shop' }],
    });
    expect(problem(link('javascript:alert(1)'))).toMatch(/link must be/);
    expect(problem(link('http://example.com'))).toMatch(/link must be/);
    expect(problem(link('//evil.example'))).toMatch(/link must be/);
  });

  it('keeps line breaks, removes control characters', () => {
    expect(
      ok([{ type: 'quote', spans: [{ text: 'one\r\ntwo\u0007' }] }]),
    ).toEqual([{ type: 'quote', spans: [{ text: 'one\ntwo' }] }]);
  });

  it('drops empty lists items, empty headings and blank edges', () => {
    expect(
      ok([
        { type: 'paragraph', spans: [] },
        { type: 'heading', spans: [{ text: '   ' }] },
        { type: 'list', ordered: true, items: [[{ text: 'a' }], []] },
        { type: 'paragraph', spans: [] },
        { type: 'rule', extra: 1 },
        { type: 'paragraph', spans: [{ text: ' ' }] },
      ]),
    ).toEqual([
      { type: 'list', ordered: true, items: [[{ text: 'a' }]] },
      { type: 'paragraph', spans: [] },
      { type: 'rule' },
    ]);
  });

  it('refuses unknown blocks, non-text pieces and too much text', () => {
    expect(problem([{ type: 'script', spans: [] }])).toMatch(/unknown/);
    expect(problem([{ type: 'paragraph', spans: [{ text: 1 }] }])).toMatch(
      /not text/,
    );
    expect(problem('<p>hi</p>')).toMatch(/not a document/);
    expect(
      problem([{ type: 'paragraph', spans: [{ text: 'x'.repeat(11) }] }], 10),
    ).toMatch(/keep it to 10/);
  });

  it('gives the plain words', () => {
    expect(
      richPlainText([
        { type: 'heading', level: 2, spans: [{ text: 'Hi' }] },
        {
          type: 'list',
          ordered: false,
          items: [[{ text: 'a' }], [{ text: 'b' }]],
        },
        { type: 'rule' },
      ]),
    ).toBe('Hi\na\nb');
  });
});

describe('rich-text block', () => {
  const own = () => true;
  it('is a block a page or post may hold', () => {
    expect(
      cleanBlocks(
        [
          {
            type: 'rich',
            doc: [{ type: 'paragraph', spans: [{ text: 'Hi' }] }],
          },
        ],
        own,
      ),
    ).toEqual({
      blocks: [
        { type: 'rich', doc: [{ type: 'paragraph', spans: [{ text: 'Hi' }] }] },
      ],
    });
  });

  it('must say something', () => {
    expect(
      cleanBlocks([{ type: 'rich', doc: [{ type: 'rule' }].slice(1) }], own),
    ).toEqual({
      problem: 'Block 1: write something or remove the block',
    });
    expect(cleanBlocks([{ type: 'rich', doc: 'x' }], own)).toEqual({
      problem: 'Block 1: The text is not a document',
    });
  });
});
