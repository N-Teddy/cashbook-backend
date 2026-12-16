import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { UserEntity } from '../../../database/entities/user.entity';
import { ChangePinDto } from '../dto/change-pin.dto';
import { ResetPinDto } from '../dto/reset-pin.dto';
import { VerifyPinDto } from '../dto/verify-pin.dto';
import { ProfilePinService } from '../services/profile-pin.service';

@ApiTags('Profile Security')
@Controller('profiles')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('JWT-auth')
export class ProfileSecurityController {
  constructor(private readonly profilePinService: ProfilePinService) {}

  @Post(':id/verify-pin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify profile security PIN code' })
  @ApiResponse({ status: 200, description: 'PIN verification result.' })
  async verifyPin(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
    @Body() dto: VerifyPinDto,
  ): Promise<{ valid: boolean; unlockToken?: string }> {
    return this.profilePinService.verifyPin(user, profileId, dto);
  }

  @Post(':id/change-pin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change or set profile security PIN code' })
  @ApiResponse({ status: 200, description: 'PIN changed successfully.' })
  async changePin(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
    @Body() dto: ChangePinDto,
  ): Promise<{ message: string }> {
    return this.profilePinService.changePin(user.id, profileId, dto);
  }

  @Post(':id/forgot-pin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request profile PIN reset OTP code via email' })
  @ApiResponse({ status: 200, description: 'PIN reset OTP dispatched.' })
  async forgotPin(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
  ): Promise<{ message: string }> {
    return this.profilePinService.forgotPin(user, profileId);
  }

  @Post(':id/reset-pin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset profile PIN using email OTP code' })
  @ApiResponse({ status: 200, description: 'PIN reset successfully.' })
  async resetPin(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
    @Body() dto: ResetPinDto,
  ): Promise<{ message: string }> {
    return this.profilePinService.resetPin(user, profileId, dto);
  }
}
