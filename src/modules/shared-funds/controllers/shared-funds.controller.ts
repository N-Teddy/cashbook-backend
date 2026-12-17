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
import { SharedFundStatus } from '../../../common/enums/shared-fund-status.enum';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { SharedFundEntity } from '../../../database/entities/shared-fund.entity';
import { CreateSharedFundDto } from '../dto/create-shared-fund.dto';
import { QuerySharedFundsDto } from '../dto/query-shared-funds.dto';
import { UpdateSharedFundDto } from '../dto/update-shared-fund.dto';
import { SharedFundsService } from '../services/shared-funds.service';

@ApiTags('Shared Funds')
@Controller('shared-funds')
@ProfileScoped()
export class SharedFundsController {
  constructor(private readonly sharedFundsService: SharedFundsService) {}

  @Get()
  @ApiOperation({ summary: 'List shared funds for active profile space' })
  @ApiResponse({ status: 200, description: 'List of shared funds' })
  async findAll(
    @ActiveProfile() profileId: string,
    @Query() query: QuerySharedFundsDto,
  ): Promise<SharedFundEntity[]> {
    return this.sharedFundsService.findAll(profileId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get shared fund details, contributions and statistics' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Shared fund entity details' })
  @ApiResponse({ status: 404, description: 'Shared fund not found' })
  async findOne(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SharedFundEntity> {
    return this.sharedFundsService.findOne(profileId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new multi-contributor shared fund pool' })
  @ApiResponse({ status: 201, description: 'Shared fund created successfully' })
  async create(
    @ActiveProfile() profileId: string,
    @Body() dto: CreateSharedFundDto,
  ): Promise<OperationResult<SharedFundEntity>> {
    return operationResult(
      await this.sharedFundsService.create(profileId, dto),
      SuccessCode.SHARED_FUND_CREATED,
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update shared fund details and status transitions' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Shared fund updated successfully' })
  @ApiResponse({ status: 400, description: 'Invalid transition or closure balance non-zero error' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSharedFundDto,
  ): Promise<OperationResult<SharedFundEntity>> {
    const successCode =
      dto.status === SharedFundStatus.CLOSED
        ? SuccessCode.SHARED_FUND_CLOSED
        : SuccessCode.SHARED_FUND_UPDATED;
    return operationResult(await this.sharedFundsService.update(profileId, id, dto), successCode);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a shared fund (checks is_refundable lock)' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Shared fund cancelled' })
  @ApiResponse({
    status: 400,
    description: 'Cannot cancel non-refundable shared fund with refunds',
  })
  async cancel(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<SharedFundEntity>> {
    return operationResult(
      await this.sharedFundsService.cancel(profileId, id),
      SuccessCode.SHARED_FUND_CANCELLED,
    );
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive a shared fund' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Shared fund archived successfully' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<SharedFundEntity>> {
    return operationResult(
      await this.sharedFundsService.archive(profileId, id),
      SuccessCode.SHARED_FUND_ARCHIVED,
    );
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive a shared fund' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Shared fund unarchived successfully' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<SharedFundEntity>> {
    return operationResult(
      await this.sharedFundsService.unarchive(profileId, id),
      SuccessCode.SHARED_FUND_UNARCHIVED,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete a shared fund' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Shared fund soft deleted' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<null>> {
    await this.sharedFundsService.delete(profileId, id);
    return operationResult(null, SuccessCode.SHARED_FUND_DELETED);
  }
}
