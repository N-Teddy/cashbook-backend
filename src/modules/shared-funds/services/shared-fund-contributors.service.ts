import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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
  ): Promise<{ message: string; updatedCount: number }> {
    await this.sharedFundsService.findOne(creatorProfileId, sharedFundId);

    const result = await this.contributionRepository.update(
      { sharedFundId, tempContributorName: dto.oldTempName },
      { tempContributorName: dto.newTempName },
    );

    if (!result.affected || result.affected === 0) {
      throw new NotFoundException(`No temporary contributions found matching '${dto.oldTempName}'`);
    }

    return {
      message: `Contributor name updated successfully from '${dto.oldTempName}' to '${dto.newTempName}'`,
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
  ): Promise<{ message: string; promotedCount: number }> {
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
        throw new NotFoundException(`Contact person with ID '${dto.personId}' not found`);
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
          throw new NotFoundException(
            `Target profile with ID '${dto.contributorProfileId}' not found`,
          );
        }
        updateFields = {
          contributorProfileId: dto.contributorProfileId,
          personId: null,
          tempContributorName: null,
        };
      }
    } else {
      throw new BadRequestException(
        'Must provide either personId or contributorProfileId for promotion',
      );
    }

    const result = await this.contributionRepository.update(
      { sharedFundId, tempContributorName: dto.tempContributorName },
      updateFields,
    );

    if (!result.affected || result.affected === 0) {
      throw new NotFoundException(
        `No temporary contributions found matching '${dto.tempContributorName}'`,
      );
    }

    return {
      message: `Promoted contributor '${dto.tempContributorName}' successfully`,
      promotedCount: result.affected,
    };
  }
}
