import { HttpStatus } from '@nestjs/common';
import { parseJsonBody } from './multipart-body';

describe('parseJsonBody', () => {
  it('parses the JSON object an upload endpoint expects', () => {
    expect(parseJsonBody('{"name":"Shoe","price":10}')).toEqual({
      name: 'Shoe',
      price: 10,
    });
  });

  it('answers 400 for malformed JSON, not 500', () => {
    // This is the behaviour change. `JSON.parse` throws `SyntaxError`, which
    // carries no `status`, so the error filter used to fall through to
    // "Internal server error" — telling a caller the server broke when they
    // had sent something unparseable. Nine endpoints did this.
    expect(() => parseJsonBody('{not json')).toThrow(
      expect.objectContaining({ status: HttpStatus.BAD_REQUEST }),
    );
  });

  it('names the field, so the caller knows which part was wrong', () => {
    expect(() => parseJsonBody('{oops', 'payload')).toThrow(
      /"payload" field must contain valid JSON/,
    );
  });

  it('does not echo the unparseable input back', () => {
    // The field can hold anything the caller chose to send, including
    // something they would not want reflected into a log or a shared screen.
    try {
      parseJsonBody('{"password":"hunter2"');
      fail('should have thrown');
    } catch (error) {
      expect((error as Error).message).not.toContain('hunter2');
    }
  });

  it('treats an absent or empty field as an empty body', () => {
    // One controller relied on this: `text ? JSON.parse(text) : {}`.
    expect(parseJsonBody(undefined)).toEqual({});
    expect(parseJsonBody('')).toEqual({});
  });

  describe('refuses valid JSON that is not an object', () => {
    // `plainToInstance` given an array returns something that is not the DTO,
    // and validation then passes on a shape nobody intended.
    it.each([
      ['an array', '[]'],
      ['null', 'null'],
      ['a number', '42'],
      ['a string', '"hello"'],
    ])('%s', (_label, input) => {
      expect(() => parseJsonBody(input)).toThrow(/must contain a JSON object/);
    });
  });
});
