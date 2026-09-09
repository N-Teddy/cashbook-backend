import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { RESPONSE_CODES } from '../constants/response-codes';
import { CustomErrorException } from '../exceptions/custom-error.exception';

export const ActiveProfile = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    if (request.profileId) {
      return request.profileId;
    }
    throw new CustomErrorException(RESPONSE_CODES.PROFILE_HEADER_MISSING);
  },
);
