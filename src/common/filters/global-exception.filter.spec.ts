import { type ArgumentsHost, NotFoundException } from '@nestjs/common';
import { ErrorCode } from '../constants/error-codes';
import type { I18nService } from '../i18n/i18n.service';
import { GlobalExceptionFilter } from './global-exception.filter';

const host = (path: string) => {
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn(), setHeader: jest.fn() };
  const req = { method: 'GET', path, route: { path: '/accounts/:id' } };
  return {
    switchToHttp: () => ({ getResponse: () => res, getRequest: () => req }),
  } as unknown as ArgumentsHost;
};

describe('GlobalExceptionFilter', () => {
  it('alerts the team once per failing route, and not for a client error', () => {
    const alert = jest.fn();
    const i18n = { t: () => 'message', langOf: () => 'en' } as unknown as I18nService;
    const filter = new GlobalExceptionFilter(i18n, alert);
    jest.spyOn(filter['logger'], 'error').mockImplementation();
    jest.spyOn(filter['logger'], 'warn').mockImplementation();

    filter.catch(new Error('database down'), host('/accounts/1'));
    filter.catch(new Error('database down'), host('/accounts/2'));
    filter.catch(new NotFoundException(), host('/accounts/3'));

    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toBe(`API ${ErrorCode.INTERNAL_SERVER_ERROR} GET /accounts/:id`);
  });
});
