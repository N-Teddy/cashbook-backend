import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { ProfileContextGuard } from '../guards/profile-context.guard';

/**
 * Class-level auth for every endpoint that acts inside the active profile:
 * a valid JWT plus an `x-profile-id` the user may use, documented the same way in Swagger.
 */
export const ProfileScoped = () =>
  applyDecorators(
    UseGuards(JwtAuthGuard, ProfileContextGuard),
    ApiBearerAuth('JWT-auth'),
    ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true }),
  );
