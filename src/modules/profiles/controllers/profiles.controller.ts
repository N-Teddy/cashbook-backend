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
import { SuccessCode } from '../../../common/constants/success-codes';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { UserEntity } from '../../../database/entities/user.entity';
import { CreateProfileDto } from '../dto/create-profile.dto';
import { UpdateProfileDto } from '../dto/update-profile.dto';
import { ProfilesService } from '../services/profiles.service';

@ApiTags('Profiles')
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
  ): Promise<OperationResult<ProfileEntity>> {
    return operationResult(
      await this.profilesService.createProfile(user.id, dto),
      SuccessCode.PROFILE_CREATED,
    );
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
  ): Promise<OperationResult<ProfileEntity>> {
    return operationResult(
      await this.profilesService.updateProfile(user, profileId, dto, unlockToken),
      SuccessCode.PROFILE_UPDATED,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete profile (must maintain at least 1 profile)' })
  @ApiResponse({ status: 200, description: 'Profile deleted successfully.' })
  async deleteProfile(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
    @Headers('x-profile-unlock') unlockToken?: string,
  ): Promise<OperationResult<null>> {
    await this.profilesService.deleteProfile(user, profileId, unlockToken);
    return operationResult(null, SuccessCode.PROFILE_DELETED);
  }

  @Post(':id/set-default')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set target profile as user primary default profile' })
  @ApiResponse({ status: 200, description: 'Default profile updated.' })
  async setDefaultProfile(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) profileId: string,
  ): Promise<OperationResult<ProfileEntity>> {
    return operationResult(
      await this.profilesService.setDefaultProfile(user.id, profileId),
      SuccessCode.PROFILE_DEFAULT_SET,
    );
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
  ): Promise<OperationResult<ProfileEntity>> {
    return operationResult(
      await this.profilesService.uploadAvatar(user, profileId, file, unlockToken),
      SuccessCode.PROFILE_AVATAR_UPDATED,
    );
  }
}
