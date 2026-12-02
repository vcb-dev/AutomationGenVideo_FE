import { newClientRequestId } from '../client-request-id';

describe('newClientRequestId', () => {
  it('sinh UUID v4 hợp lệ và mỗi lần một khác', () => {
    const a = newClientRequestId();
    const b = newClientRequestId();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a).not.toBe(b);
  });
});
