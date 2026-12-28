import { accountOf } from './guess-limit';

describe('accountOf', () => {
  it('counts by email whatever its case, and by address when no email is sent', () => {
    expect(accountOf({ ip: '1.2.3.4', body: { email: ' Ada@Example.com ' } })).toBe(
      'ada@example.com',
    );
    expect(accountOf({ ip: '1.2.3.4', body: {} })).toBe('1.2.3.4');
    // Not yet validated: a client may send anything.
    expect(accountOf({ ip: '1.2.3.4', body: { email: { $ne: '' } } })).toBe('1.2.3.4');
    expect(accountOf({ ip: '1.2.3.4' })).toBe('1.2.3.4');
  });
});
