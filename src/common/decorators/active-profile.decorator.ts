import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const ActiveProfile = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined => {
    const request = ctx.switchToHttp().getRequest();
    const headerVal = request.headers['x-profile-id'] || request.headers['X-Profile-ID'];
    return (Array.isArray(headerVal) ? headerVal[0] : headerVal) || request.profileId;
  },
);
