import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import { PersonEntity } from '../../../database/entities/person.entity';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { SharedFundContributionEntity } from '../../../database/entities/shared-fund-contribution.entity';
import { PromoteContributorDto } from '../dto/promote-contributor.dto';
import { UpdateContributorNameDto } from '../dto/update-contributor-name.dto';
import { SharedFundsService } from './shared-funds.service';

/** Contributor identity on a shared fund: renaming a guest and promoting a guest to a linked profile/person. */
@Injectable()
export class SharedFundContributorsService {
  constructor(
    @InjectRepository(SharedFundContributionEntity)
    private readonly contributionRepository: Repository<SharedFundContributionEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
    private readonly sharedFundsService: SharedFundsService,
  ) {}

  /**
   * Updates display name for all temporary contribution records under a given name.
   */
  async updateContributorName(
    creatorProfileId: string,
    sharedFundId: string,
    dto: UpdateContributorNameDto,
  ): Promise<{ updatedCount: number }> {
    await this.sharedFundsService.findOne(creatorProfileId, sharedFundId);

    const result = await this.contributionRepository.update(
      { sharedFundId, tempContributorName: dto.oldTempName },
      { tempContributorName: dto.newTempName },
    );

    if (!result.affected || result.affected === 0) {
      throw new NotFoundAppException(ErrorCode.SHARED_FUND_TEMP_CONTRIBUTOR_NOT_FOUND, {
        name: dto.oldTempName,
      });
    }

    return {
      updatedCount: result.affected,
    };
  }

  /**
   * Promotes a temporary contributor name to a Contact Person ID or registered Profile ID.
   */
  async promoteContributor(
    creatorProfileId: string,
    sharedFundId: string,
    dto: PromoteContributorDto,
  ): Promise<{ promotedCount: number }> {
    await this.sharedFundsService.findOne(creatorProfileId, sharedFundId);

    let updateFields: {
      personId?: string | null;
      contributorProfileId?: string | null;
      tempContributorName: null;
    };

    if (dto.personId) {
      const person = await this.personRepository.findOne({
        where: { id: dto.personId, profileId: creatorProfileId },
      });
      if (!person) {
        throw new NotFoundAppException(ErrorCode.PERSON_NOT_FOUND);
      }
      updateFields = { personId: person.id, contributorProfileId: null, tempContributorName: null };
    } else if (dto.contributorProfileId) {
      // Check if contributorProfileId is actually a contact person ID
      const person = await this.personRepository.findOne({
        where: { id: dto.contributorProfileId, profileId: creatorProfileId },
      });
      if (person) {
        updateFields = {
          personId: person.id,
          contributorProfileId: null,
          tempContributorName: null,
        };
      } else {
        const targetProfile = await this.profileRepository.findOne({
          where: { id: dto.contributorProfileId },
        });
        if (!targetProfile) {
          throw new NotFoundAppException(ErrorCode.PROFILE_NOT_FOUND);
        }
        updateFields = {
          contributorProfileId: dto.contributorProfileId,
          personId: null,
          tempContributorName: null,
        };
      }
    } else {
      throw new BadRequestAppException(ErrorCode.SHARED_FUND_PROMOTION_TARGET_REQUIRED);
    }

    const result = await this.contributionRepository.update(
      { sharedFundId, tempContributorName: dto.tempContributorName },
      updateFields,
    );

    if (!result.affected || result.affected === 0) {
      throw new NotFoundAppException(ErrorCode.SHARED_FUND_TEMP_CONTRIBUTOR_NOT_FOUND, {
        name: dto.tempContributorName,
      });
    }

    return {
      promotedCount: result.affected,
    };
  }
}
