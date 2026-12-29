import { PersonEntity } from '../../database/entities/person.entity';
import { SharedFundContributionEntity } from '../../database/entities/shared-fund-contribution.entity';
import { guestSeed } from './avatar.util';

describe('avatars', () => {
  it('gives a guest one face per fund, whatever the case or spaces of the typed name', () => {
    expect(guestSeed('f1', ' Tom ')).toBe(guestSeed('f1', 'tom'));
    expect(guestSeed('f1', 'Tom')).not.toBe(guestSeed('f1', 'Ben'));
    expect(guestSeed('f1', 'Tom')).not.toBe(guestSeed('f2', 'Tom'));
  });

  it('is offered to a person without a photo only', () => {
    const p = Object.assign(new PersonEntity(), { id: 'p1', image: null as string | null });
    p.setAvatar();
    expect(p.avatar).toBe('/avatars/portrait/p1.svg');
    p.image = 'https://example.com/me.jpg';
    p.setAvatar();
    expect(p.avatar).toBeNull();
  });

  it('is offered to a typed name, not to a linked contributor', () => {
    const e = Object.assign(new SharedFundContributionEntity(), {
      sharedFundId: 'f1',
      tempContributorName: 'Tom' as string | null,
    });
    e.setAvatar();
    expect(e.tempContributorAvatar).toBe(`/avatars/portrait/${guestSeed('f1', 'Tom')}.svg`);
    e.tempContributorName = null;
    e.setAvatar();
    expect(e.tempContributorAvatar).toBeNull();
  });
});
