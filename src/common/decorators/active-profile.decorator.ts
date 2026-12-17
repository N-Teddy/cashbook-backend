import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { ErrorCode } from '../constants/error-codes';
import { BadRequestAppException } from '../exceptions/app.exception';

export const ActiveProfile = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    if (request.profileId) {
      return request.profileId;
    }
    throw new BadRequestAppException(ErrorCode.PROFILE_HEADER_MISSING);
  },
);
