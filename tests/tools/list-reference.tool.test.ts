/**
 * @fileoverview Offline reference wire contract and complete rendering tests.
 * @module tests/tools/list-reference.tool.test
 */
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listReferenceTool } from '@/mcp-server/tools/definitions/list-reference.tool.js';

afterEach(() => vi.unstubAllGlobals());

describe('datamuse_list_reference', () => {
  it.each(['all', 'relations', 'metadata', 'combinations', 'limitations'] as const)(
    'returns the complete %s reference on both surfaces without network I/O',
    async (topic) => {
      const fetch = vi.fn(() => {
        throw new Error('Offline reference must not fetch');
      });
      vi.stubGlobal('fetch', fetch);
      const result = await runToolContract(listReferenceTool, { topic });
      expect(result.isError).not.toBe(true);
      expect(result.structuredContent).toEqual(expect.schemaMatching(listReferenceTool.output));
      const data = listReferenceTool.output.parse(result.structuredContent);
      expect(data?.topic).toBe(topic);
      expect(data?.sections).toHaveLength(topic === 'all' ? 4 : 1);
      const text = result.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('\n');
      expect(JSON.parse(text.split('```json\n')[1]!.split('\n```')[0]!)).toEqual(data);
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('defaults to all sections in documented order and retains substantive guidance', async () => {
    const result = await runToolContract(listReferenceTool, {});
    const data = listReferenceTool.output.parse(result.structuredContent);
    expect(data.sections.map((section) => section.topic)).toEqual([
      'relations',
      'metadata',
      'combinations',
      'limitations',
    ]);
    expect(data.sections[0]?.text).toContain('broader (rel_spc): broader category');
    expect(data.sections[0]?.text).toContain('parts (rel_com): part of the target');
    expect(data.sections[1]?.text).toContain('per million words');
    expect(data.sections[1]?.text).toContain('ipa=1');
    expect(data.sections[2]?.text).toContain('conjunction, not a union');
    expect(data.sections[3]?.text).toContain('February 1, 2027');
    expect(data.sections[3]?.text).not.toContain('January 1');
    expect(data.sections[3]?.text).toContain('no continuation beyond index 999');
    expect(data.sections[0]?.text).toContain('Phrase relations may have limited coverage');
    expect(data.sections[1]?.text).toContain(
      '0 unstressed, 1 primary stress, and 2 secondary stress',
    );
    expect(data.sections[1]?.text).toContain('include_ipa implies pronunciation');
    for (const pattern of [
      '//listen',
      'c@t',
      's#@p',
      '*+abc',
      'b????-e',
      'hipopatamus',
      'b*,*d,?????',
      '?????,*c*,*r*,*a*-eo',
      '//we???',
      're//teeprsn',
      '//blabrcs//e',
    ])
      expect(data.sections[2]?.text).toContain(pattern);
    expect(data.sections[2]?.text).toContain('including y');
    expect(data.sections[2]?.text).toContain('neither requires every listed letter');
    expect(data.sections[2]?.text).toContain('topics influence ordering only');
    expect(data.sections[2]?.text).toContain('at least 1000');
    expect(data.sections[2]?.text).toContain('NFC');
    expect(data.sections[2]?.text).toContain('Spanish');
    expect(data.sections[0]?.text).toContain('accent');
    expect(data.sections[0]?.text).toContain('target');
    for (const field of [
      'scannedCount',
      'matchedCount',
      'nextOffset',
      'max=1000',
      '999 candidates',
    ])
      expect(data.sections[3]?.text).toContain(field);
    expect(data.sections[3]?.text).not.toContain('offset+effective limit');
    expect(data.sections[3]?.text).not.toContain('64,000');
    expect(data.sections[3]?.text).not.toContain('truncated');
    expect(data.sections[3]?.text).toContain('limit is the only page boundary');
  });

  it('explains how to interpret raw query echo tags', async () => {
    const result = await runToolContract(listReferenceTool, { topic: 'metadata' });
    const data = listReferenceTool.output.parse(result.structuredContent);
    const text = data.sections[0]?.text;
    expect(text).toContain('query marks the echo');
    expect(text).toContain('spellcor: tags are upstream spelling suggestions');
    expect(text).toContain('f:0.000000');
    expect(text).toContain('A missing f: tag leaves frequency unknown.');
    for (const term of [
      'max_definitions',
      'definitionCount',
      'Google Books Ngrams',
      'hyphenated',
      'café',
      'spelled_like',
      'most common first',
    ])
      expect(text).toContain(term);
  });

  it.each(['ALL', '  MeTaDaTa  '])('normalizes topic %j on both surfaces', async (topic) => {
    const result = await runToolContract(listReferenceTool, { topic } as { topic: 'all' });
    const data = listReferenceTool.output.parse(result.structuredContent);
    expect(data.topic).toBe(topic === 'ALL' ? 'all' : 'metadata');
    expect(result.content).toContainEqual({
      type: 'text',
      text: expect.stringContaining(`"topic":"${data.topic}"`),
    });
  });

  it.each([{ topic: 'unknown' }, { extra: true }])(
    'rejects invalid reference arguments %j on both surfaces',
    async (input) => {
      const result = await runToolContract(listReferenceTool, input as { topic: 'all' });
      expect(result.isError).toBe(true);
      expect(result.structuredContent).toMatchObject({
        error: { code: JsonRpcErrorCode.InvalidParams },
      });
      expect(
        result.content.some((block) => block.type === 'text' && block.text.includes('error')),
      ).toBe(true);
    },
  );
});
