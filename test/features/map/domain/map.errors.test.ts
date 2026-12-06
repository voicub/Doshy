import { describe, expect, it } from 'vitest';
import {
  clientMessage,
  MapClientError,
  MapError,
  NOT_ADMIN,
  UNREACHABLE,
  plainError,
} from '@/features/map/domain/map.errors';

const NOT_EDITABLE = 'That zone cannot be edited here.';
const haFailure = (haCode: string) =>
  Object.assign(new Error('raw text with secret-token'), { haCode });

describe('plainError', () => {
  it('keeps a MapError as it is', () => {
    const e = new MapError(413, 'Too large.');
    expect(plainError(e, NOT_EDITABLE)).toBe(e);
  });

  it('maps the Home Assistant error codes to a status and a plain sentence', () => {
    expect(plainError(haFailure('unauthorized'), NOT_EDITABLE)).toMatchObject({
      status: 403,
      message: NOT_ADMIN,
    });
    expect(plainError(haFailure('not_found'), NOT_EDITABLE)).toMatchObject({
      status: 404,
      message: NOT_EDITABLE,
    });
    expect(plainError(haFailure('invalid_format'), NOT_EDITABLE)).toMatchObject({
      status: 400,
      message: 'Home Assistant did not accept that change.',
    });
  });

  it('never repeats the raw text of Home Assistant', () => {
    expect(plainError(haFailure('anything'), NOT_EDITABLE).message).not.toMatch(/secret/);
  });

  it('says the token was refused', () => {
    expect(plainError(new Error('Home Assistant refused the token'), NOT_EDITABLE)).toMatchObject({
      status: 502,
      message: 'Home Assistant refused the access token.',
    });
  });

  it('turns anything else (a closed socket, a timeout, a string) into unreachable', () => {
    expect(plainError(new Error('Connection closed'), NOT_EDITABLE)).toMatchObject({
      status: 502,
      message: UNREACHABLE,
    });
    expect(plainError('boom', NOT_EDITABLE)).toMatchObject({ status: 502, message: UNREACHABLE });
  });
});

describe('clientMessage', () => {
  it('shows the sentence of a map request error', () => {
    expect(clientMessage(new MapClientError('The name needs 1 to 64 characters.'))).toBe(
      'The name needs 1 to 64 characters.',
    );
  });

  it('never shows the text of any other error', () => {
    expect(clientMessage(new TypeError('fetch failed'))).toBe('That could not be done right now.');
    expect(clientMessage('boom', 'Try later.')).toBe('Try later.');
  });
});
