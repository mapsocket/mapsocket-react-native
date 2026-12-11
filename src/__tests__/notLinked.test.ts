jest.mock('../NativeMapSocket', () => ({ __esModule: true, default: null }));

import { MapSocket, MapSocketError } from '../index';

describe('without the native module', () => {
  it('still refuses sk_ keys first', async () => {
    await expect(MapSocket.initialize('sk_live_example')).rejects.toMatchObject(
      {
        code: 'secret_key_not_allowed',
      }
    );
  });

  it('rejects calls with not_linked', async () => {
    const err = await MapSocket.initialize('pk_live_example').catch((e) => e);
    expect(err).toBeInstanceOf(MapSocketError);
    expect(err.code).toBe('not_linked');
  });
});
