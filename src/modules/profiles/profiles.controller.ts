import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ProfilesService } from './profiles.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { UserEntity } from '../../database/entities/user.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { CreateProfileDto } from './dto/create-profile.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { VerifyPinDto } from './dto/verify-pin.dto';
import { ChangePinDto } from './dto/change-pin.dto';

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
    @Param('id') profileId: string,
  ): Promise<ProfileEntity> {
    return this.profilesService.findProfileById(user.id, profileId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update profile settings (name, avatar, country, currency, security)' })
  @ApiResponse({ status: 200, description: 'Profile updated successfully.' })
  async updateProfile(
    @CurrentUser() user: UserEntity,
    @Param('id') profileId: string,
    @Body() dto: UpdateProfileDto,
  ): Promise<ProfileEntity> {
    return this.profilesService.updateProfile(user.id, profileId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete profile (must maintain at least 1 profile)' })
  @ApiResponse({ status: 200, description: 'Profile deleted successfully.' })
  async deleteProfile(
    @CurrentUser() user: UserEntity,
    @Param('id') profileId: string,
  ): Promise<{ message: string }> {
    return this.profilesService.deleteProfile(user.id, profileId);
  }

  @Post(':id/set-default')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set target profile as user primary default profile' })
  @ApiResponse({ status: 200, description: 'Default profile updated.' })
  async setDefaultProfile(
    @CurrentUser() user: UserEntity,
    @Param('id') profileId: string,
  ): Promise<ProfileEntity> {
    return this.profilesService.setDefaultProfile(user.id, profileId);
  }

  @Post(':id/verify-pin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify profile security PIN code' })
  @ApiResponse({ status: 200, description: 'PIN verification result.' })
  async verifyPin(
    @CurrentUser() user: UserEntity,
    @Param('id') profileId: string,
    @Body() dto: VerifyPinDto,
  ): Promise<{ valid: boolean }> {
    return this.profilesService.verifyPin(user.id, profileId, dto);
  }

  @Post(':id/change-pin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change or set profile security PIN code' })
  @ApiResponse({ status: 200, description: 'PIN changed successfully.' })
  async changePin(
    @CurrentUser() user: UserEntity,
    @Param('id') profileId: string,
    @Body() dto: ChangePinDto,
  ): Promise<{ message: string }> {
    return this.profilesService.changePin(user.id, profileId, dto);
  }
}
