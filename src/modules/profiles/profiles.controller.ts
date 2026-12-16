import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { UserEntity } from '../../database/entities/user.entity';
import { ChangePinDto } from './dto/change-pin.dto';
import { CreateProfileDto } from './dto/create-profile.dto';
import { ResetPinDto } from './dto/reset-pin.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { VerifyPinDto } from './dto/verify-pin.dto';
import { ProfilesService } from './profiles.service';

@ApiTags('Profiles Management')
@Controller('profiles')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('JWT-auth')
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new user profile' })
  @ApiResponse({ status: 201, description: 'Profile created successfully.' })
  async createProfile(
    @CurrentUser() user: UserEntity,
    @Body() dto: CreateProfileDto,
  ): Promise<ProfileEntity> {
    return this.profilesService.createProfile(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all profiles owned by authenticated user' })
  @ApiResponse({ status: 200, description: 'List of active profiles.' })
  async findAllUserProfiles(@CurrentUser() user: UserEntity): Promise<ProfileEntity[]> {
    return this.profilesService.findAllUserProfiles(user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get profile details by profile ID' })
  @ApiResponse({ status: 200, description: 'Profile details.' })
  async findProfileById(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
  ): Promise<ProfileEntity> {
    return this.profilesService.findProfileById(user.id, profileId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update profile settings (name, avatar, country, currency, security)' })
  @ApiResponse({ status: 200, description: 'Profile updated successfully.' })
  async updateProfile(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
    @Body() dto: UpdateProfileDto,
    @Headers('x-profile-unlock') unlockToken?: string,
  ): Promise<ProfileEntity> {
    return this.profilesService.updateProfile(user, profileId, dto, unlockToken);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete profile (must maintain at least 1 profile)' })
  @ApiResponse({ status: 200, description: 'Profile deleted successfully.' })
  async deleteProfile(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
    @Headers('x-profile-unlock') unlockToken?: string,
  ): Promise<{ message: string }> {
    return this.profilesService.deleteProfile(user, profileId, unlockToken);
  }

  @Post(':id/set-default')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set target profile as user primary default profile' })
  @ApiResponse({ status: 200, description: 'Default profile updated.' })
  async setDefaultProfile(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
  ): Promise<ProfileEntity> {
    return this.profilesService.setDefaultProfile(user.id, profileId);
  }

  @Post(':id/verify-pin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify profile security PIN code' })
  @ApiResponse({ status: 200, description: 'PIN verification result.' })
  async verifyPin(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
    @Body() dto: VerifyPinDto,
  ): Promise<{ valid: boolean; unlockToken?: string }> {
    return this.profilesService.verifyPin(user, profileId, dto);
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
    return this.profilesService.changePin(user.id, profileId, dto);
  }

  @Post(':id/forgot-pin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request profile PIN reset OTP code via email' })
  @ApiResponse({ status: 200, description: 'PIN reset OTP dispatched.' })
  async forgotPin(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
  ): Promise<{ message: string }> {
    return this.profilesService.forgotPin(user, profileId);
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
    return this.profilesService.resetPin(user, profileId, dto);
  }

  @Post(':id/avatar')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload profile avatar image' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiResponse({ status: 200, description: 'Avatar uploaded and profile updated.' })
  async uploadAvatar(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
    @UploadedFile() file: Express.Multer.File,
    @Headers('x-profile-unlock') unlockToken?: string,
  ): Promise<ProfileEntity> {
    return this.profilesService.uploadAvatar(user, profileId, file, unlockToken);
  }
}
