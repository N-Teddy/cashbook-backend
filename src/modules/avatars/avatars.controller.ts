import { createAvatar } from '@dicebear/core';
import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { portrait } from './portrait.style';

@ApiTags('Avatars')
@Controller('avatars')
export class AvatarsController {
  /** Public, as an image tag sends no session: the seed is a random id or a hash and tells nothing. */
  @Public()
  @Get('portrait/:seed.svg')
  @ApiOperation({ summary: 'Draw the avatar of a person or contributor without a photo' })
  @ApiProduces('image/svg+xml')
  draw(@Param('seed') seed: string, @Res() res: Response) {
    if (!/^[0-9a-f-]{32,36}$/.test(seed)) throw new NotFoundException();
    res
      .type('svg')
      .set('Cache-Control', 'public, max-age=31536000, immutable')
      .send(createAvatar(portrait, { seed }).toString());
  }
}
