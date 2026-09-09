import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { ALL_COUNTRIES } from '../constants/countries.data';
import { DEFAULT_ACTIVE_REGIONS } from '../constants/regions.constant';

@ValidatorConstraint({ name: 'isSupportedCountry', async: false })
export class IsSupportedCountryConstraint implements ValidatorConstraintInterface {
  validate(countryCode: unknown): boolean {
    if (typeof countryCode !== 'string') return false;
    const clean = countryCode.trim().toUpperCase();
    const country = ALL_COUNTRIES[clean];
    return !!country && DEFAULT_ACTIVE_REGIONS.includes(country.region);
  }

  defaultMessage(): string {
    return 'Country code must be a supported 2-letter ISO code in the active region (e.g. CM, NG, KE, GH, ZA, CI, SN)';
  }
}

export function IsSupportedCountry(validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [],
      validator: IsSupportedCountryConstraint,
    });
  };
}
