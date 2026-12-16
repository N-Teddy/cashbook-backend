import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../../common/guards/profile-context.guard';
import { AccountEntity } from '../../../database/entities/account.entity';
import { CreateAccountDto } from '../dto/create-account.dto';
import { QueryAccountsDto } from '../dto/query-accounts.dto';
import { UpdateAccountDto } from '../dto/update-account.dto';
import { AccountsService } from '../services/accounts.service';

@ApiTags('Accounts')
@Controller('accounts')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get()
  @ApiOperation({ summary: 'List accounts belonging to active profile' })
  @ApiResponse({ status: 200, description: 'List of accounts.' })
  async findAll(
    @ActiveProfile() profileId: string,
    @Query() query: QueryAccountsDto,
  ): Promise<AccountEntity[]> {
    return this.accountsService.findAll(profileId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get account details by ID' })
  @ApiParam({ name: 'id', description: 'Account UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Account details.' })
  async findOne(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AccountEntity> {
    return this.accountsService.findOne(profileId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new physical account' })
  @ApiResponse({ status: 201, description: 'Account created successfully.' })
  async create(
    @ActiveProfile() profileId: string,
    @Body() dto: CreateAccountDto,
  ): Promise<AccountEntity> {
    return this.accountsService.create(profileId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update physical account details' })
  @ApiParam({ name: 'id', description: 'Account UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Account updated successfully.' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAccountDto,
  ): Promise<AccountEntity> {
    return this.accountsService.update(profileId, id, dto);
  }

  @Post(':id/default')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set account as the default account for transactions' })
  @ApiParam({ name: 'id', description: 'Account UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Account set as default successfully.' })
  async setDefault(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AccountEntity> {
    return this.accountsService.setDefault(profileId, id);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive account' })
  @ApiParam({ name: 'id', description: 'Account UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Account archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AccountEntity> {
    return this.accountsService.archive(profileId, id);
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive account' })
  @ApiParam({ name: 'id', description: 'Account UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Account unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AccountEntity> {
    return this.accountsService.unarchive(profileId, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete account' })
  @ApiParam({ name: 'id', description: 'Account UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Account soft deleted successfully.' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ message: string }> {
    return this.accountsService.delete(profileId, id);
  }
}
