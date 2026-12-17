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
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { AccountEntity } from '../../../database/entities/account.entity';
import { CreateAccountDto } from '../dto/create-account.dto';
import { QueryAccountsDto } from '../dto/query-accounts.dto';
import { UpdateAccountDto } from '../dto/update-account.dto';
import { AccountsService } from '../services/accounts.service';

@ApiTags('Accounts')
@Controller('accounts')
@ProfileScoped()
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
  ): Promise<OperationResult<AccountEntity>> {
    return operationResult(
      await this.accountsService.create(profileId, dto),
      SuccessCode.ACCOUNT_CREATED,
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update physical account details' })
  @ApiParam({ name: 'id', description: 'Account UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Account updated successfully.' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAccountDto,
  ): Promise<OperationResult<AccountEntity>> {
    return operationResult(
      await this.accountsService.update(profileId, id, dto),
      SuccessCode.ACCOUNT_UPDATED,
    );
  }

  @Post(':id/default')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set account as the default account for transactions' })
  @ApiParam({ name: 'id', description: 'Account UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Account set as default successfully.' })
  async setDefault(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<AccountEntity>> {
    return operationResult(
      await this.accountsService.setDefault(profileId, id),
      SuccessCode.ACCOUNT_SET_AS_DEFAULT,
    );
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive account' })
  @ApiParam({ name: 'id', description: 'Account UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Account archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<AccountEntity>> {
    return operationResult(
      await this.accountsService.archive(profileId, id),
      SuccessCode.ACCOUNT_ARCHIVED,
    );
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive account' })
  @ApiParam({ name: 'id', description: 'Account UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Account unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<AccountEntity>> {
    return operationResult(
      await this.accountsService.unarchive(profileId, id),
      SuccessCode.ACCOUNT_UNARCHIVED,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete account' })
  @ApiParam({ name: 'id', description: 'Account UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Account soft deleted successfully.' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<null>> {
    await this.accountsService.delete(profileId, id);
    return operationResult(null, SuccessCode.ACCOUNT_DELETED);
  }
}
