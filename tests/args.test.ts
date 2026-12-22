import { describe, test, expect } from 'bun:test';
import { resolveCommand } from '../src/dispatch.ts';
import { parseArgs, coerceValue } from '../src/args.ts';
import type { CommandMeta } from '../src/commands.ts';

const spacemoltMeta: CommandMeta = {
  toolGroup: 'spacemolt',
  action: 'travel',
  operationId: 'spacemolt_travel',
  summary: 'travel',
  params: [
    { name: 'id', type: 'string', description: '', required: false, positionalIndex: 0 },
    { name: 'quantity', type: 'integer', description: '', required: false, positionalIndex: 1 },
    { name: 'text', type: 'string', description: '', required: false, positionalIndex: 2 },
  ],
  isAmbiguous: false,
};

const marketMeta: CommandMeta = {
  toolGroup: 'spacemolt_market',
  action: 'create_sell_order',
  operationId: 'spacemolt_market_create_sell_order',
  summary: 'create_sell_order',
  params: [
    { name: 'item_id', type: 'string', description: '', required: false, positionalIndex: 0 },
    { name: 'quantity', type: 'integer', description: '', required: false, positionalIndex: 1 },
    { name: 'price', type: 'integer', description: '', required: false, positionalIndex: 2 },
    { name: 'order_id', type: 'string', description: '', required: false, positionalIndex: -1 },
  ],
  isAmbiguous: true,
};

const chatMeta: CommandMeta = {
  toolGroup: 'spacemolt_social',
  action: 'chat',
  operationId: 'spacemolt_social_chat',
  summary: 'chat',
  params: [
    { name: 'target', type: 'string', description: '', required: false, positionalIndex: 0 },
    { name: 'content', type: 'string', description: '', required: false, positionalIndex: 1 },
    { name: 'title', type: 'string', description: '', required: false, positionalIndex: 2 },
  ],
  isAmbiguous: false,
};

describe('parseArgs', () => {
  test('positional args map to params by index', () => {
    const result = parseArgs(['travel', 'sol_belt'], spacemoltMeta);
    expect(result.command).toBe('travel');
    expect(result.payload).toEqual({ id: 'sol_belt' });
  });

  test('multiple positional args', () => {
    const result = parseArgs(['create_sell_order', 'ore_iron', '10', '50'], marketMeta);
    expect(result.payload).toEqual({ item_id: 'ore_iron', quantity: 10, price: 50 });
  });

  test('key=value args', () => {
    const result = parseArgs(['travel', 'id=sol_belt'], spacemoltMeta);
    expect(result.payload).toEqual({ id: 'sol_belt' });
  });

  test('mixed positional and key=value', () => {
    const result = parseArgs(['create_sell_order', 'ore_iron', 'quantity=10', 'price=50'], marketMeta);
    expect(result.payload).toEqual({ item_id: 'ore_iron', quantity: 10, price: 50 });
  });

  test('integer type coercion from positional', () => {
    const result = parseArgs(['travel', 'sol_belt', '5'], spacemoltMeta);
    expect(result.payload).toEqual({ id: 'sol_belt', quantity: 5 });
  });

  test('integer type coercion from key=value', () => {
    const result = parseArgs(['travel', 'quantity=10'], spacemoltMeta);
    expect(result.payload).toEqual({ quantity: 10 });
  });

  test('rest arg: last positional consumes remaining args', () => {
    const result = parseArgs(['chat', 'local', 'hello', 'world', 'how', 'are', 'you'], chatMeta);
    expect(result.payload).toEqual({ target: 'local', content: 'hello world how are you' });
  });

  test('text with an equals sign stays text', () => {
    const meta = resolveCommand('chat')!.meta;
    const { payload } = parseArgs(['chat', 'local', 'the price = 5 credits'], meta);
    expect(payload).toEqual({ target: 'local', content: 'the price = 5 credits' });
  });

  test('no args returns empty payload', () => {
    const result = parseArgs(['travel'], spacemoltMeta);
    expect(result.payload).toEqual({});
  });

  test('null meta returns empty payload', () => {
    const result = parseArgs(['unknown', 'arg1', 'arg2'], null);
    expect(result.payload).toEqual({});
  });
});

describe('coerceValue', () => {
  test('integer conversion', () => {
    expect(coerceValue('42', 'integer')).toBe(42);
  });

  test('NaN integer throws ArgError', () => {
    expect(() => coerceValue('not_a_number', 'integer')).toThrow('Invalid integer value');
  });

  test.each(['1,500', '10k', '1.5', '10abc', ''])('integer rejects %p instead of cutting it short', (value) => {
    expect(() => coerceValue(value, 'integer')).toThrow('Invalid integer value');
  });

  test('number rejects trailing text', () => {
    expect(() => coerceValue('1,500.5', 'number')).toThrow('Invalid number value');
  });

  test('boolean true', () => {
    expect(coerceValue('true', 'boolean')).toBe(true);
  });

  test('boolean false', () => {
    expect(coerceValue('false', 'boolean')).toBe(false);
  });

  test('non-boolean string throws ArgError', () => {
    expect(() => coerceValue('yes', 'boolean')).toThrow('Invalid boolean value');
  });

  test('string type passes through', () => {
    expect(coerceValue('hello', 'string')).toBe('hello');
  });

  test('number type uses parseFloat', () => {
    expect(coerceValue('3.14', 'number')).toBe(3.14);
  });

  test('number type handles integers', () => {
    expect(coerceValue('42', 'number')).toBe(42);
  });

  test('NaN number throws ArgError', () => {
    expect(() => coerceValue('abc', 'number')).toThrow('Invalid number value');
  });
});

describe('parseArgs required param validation', () => {
  const requiredMeta: CommandMeta = {
    toolGroup: 'spacemolt',
    action: 'sell',
    operationId: 'spacemolt_sell',
    summary: 'sell',
    params: [
      { name: 'id', type: 'string', description: '', required: true, positionalIndex: 0 },
      { name: 'quantity', type: 'integer', description: '', required: true, positionalIndex: 1 },
    ],
    isAmbiguous: false,
  };

  test('throws on missing required params with no args', () => {
    expect(() => parseArgs(['sell'], requiredMeta)).toThrow('Missing required parameter');
  });

  test('throws on partially missing required params', () => {
    expect(() => parseArgs(['sell', 'ore_iron'], requiredMeta)).toThrow('Missing required parameter');
  });

  test('passes when all required params provided', () => {
    const result = parseArgs(['sell', 'ore_iron', '10'], requiredMeta);
    expect(result.payload).toEqual({ id: 'ore_iron', quantity: 10 });
  });
});

describe('array and object params', () => {
  const declareMeta: CommandMeta = {
    toolGroup: 'spacemolt_faction',
    action: 'declare',
    operationId: 'spacemolt_faction_declare',
    summary: 'declare',
    params: [
      { name: 'clauses', type: 'array', description: '', required: false, positionalIndex: -1 },
      { name: 'co_signer_ids', type: 'array', description: '', required: false, positionalIndex: -1 },
      { name: 'settings', type: 'object', description: '', required: false, positionalIndex: -1 },
    ],
    isAmbiguous: false,
  };

  test('parses a JSON array of objects', () => {
    const result = parseArgs(
      ['declare', 'clauses=[{"type":"claim","systems":["arneb"]},{"type":"free_text","text":"Hi, all."}]'],
      declareMeta,
    );
    expect(result.payload.clauses).toEqual([
      { type: 'claim', systems: ['arneb'] },
      { type: 'free_text', text: 'Hi, all.' },
    ]);
  });

  test('splits a comma list into a string array', () => {
    const result = parseArgs(['declare', 'co_signer_ids=BUSY,ABC'], declareMeta);
    expect(result.payload.co_signer_ids).toEqual(['BUSY', 'ABC']);
  });

  test('parses a JSON object', () => {
    const result = parseArgs(['declare', 'settings={"a":1}'], declareMeta);
    expect(result.payload.settings).toEqual({ a: 1 });
  });

  test('throws on invalid JSON', () => {
    expect(() => coerceValue('[{"type":', 'array')).toThrow('Invalid JSON');
    expect(() => coerceValue('nope', 'object')).toThrow('Invalid JSON');
  });
});
