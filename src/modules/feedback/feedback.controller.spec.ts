import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { AppConfigService } from '../../common/config/config.service';
import type { I18nService } from '../../common/i18n/i18n.service';
import type { UserEntity } from '../../database/entities/user.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { FeedbackController } from './feedback.controller';
import { SendFeedbackDto } from './send-feedback.dto';

// Their @nestjs imports are ESM only, which jest cannot load.
jest.mock('../../common/config/config.service', () => ({ AppConfigService: class {} }));
jest.mock('../../common/guards/jwt-auth.guard', () => ({ JwtAuthGuard: class {} }));

const setup = (supportEmail: string) => {
  const service = new NotificationsService(
    { supportEmail, smtpFrom: 'app@test.local' } as AppConfigService,
    {} as I18nService,
  );
  const sendMail = jest.fn().mockResolvedValue({});
  (service as unknown as { transporter: unknown }).transporter = { sendMail };
  return { controller: new FeedbackController(service), sendMail };
};
const user = { email: 'user@test.local' } as UserEntity;

describe('FeedbackController', () => {
  it('shares the address of the user only when they accept an answer', async () => {
    const { controller, sendMail } = setup('support@test.local');
    await controller.send(user, { kind: 'idea', message: 'PDF export', canReply: true });
    await controller.send(user, { kind: 'idea', message: 'PDF export', canReply: false });
    expect(sendMail.mock.calls[0][0]).toMatchObject({
      to: 'support@test.local',
      replyTo: user.email,
    });
    expect(JSON.stringify(sendMail.mock.calls[1][0])).not.toContain(user.email);
  });

  it('fails instead of losing the message when there is no support mailbox', async () => {
    const { controller, sendMail } = setup('');
    await expect(
      controller.send(user, { kind: 'idea', message: 'PDF export', canReply: true }),
    ).rejects.toThrow('SUPPORT_EMAIL');
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('mails a crash report to support, and never fails for lack of a mailbox', async () => {
    const report = { message: 'boom', where: 'screen', app: '0.0.4 android 14', fatal: true };
    const withBox = setup('support@test.local');
    await withBox.controller.crash(report);
    expect(withBox.sendMail.mock.calls[0][0]).toMatchObject({
      to: 'support@test.local',
      subject: 'Cashbook problem: app crash 0.0.4 android 14 (screen)',
    });
    const without = setup('');
    await expect(without.controller.crash(report)).resolves.toBeDefined();
    expect(without.sendMail).not.toHaveBeenCalled();
  });

  it('refuses a blank message', () => {
    const dto = plainToInstance(SendFeedbackDto, { kind: 'idea', message: '  ', canReply: true });
    expect(validateSync(dto).map((e) => e.property)).toEqual(['message']);
  });
});
