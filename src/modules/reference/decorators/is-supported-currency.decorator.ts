import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { ALL_CURRENCIES } from '../constants/currencies.data';
import { DEFAULT_ACTIVE_REGIONS } from '../constants/regions.constant';

@ValidatorConstraint({ name: 'isSupportedCurrency', async: false })
export class IsSupportedCurrencyConstraint implements ValidatorConstraintInterface {
  validate(currencyCode: unknown): boolean {
    if (typeof currencyCode !== 'string') return false;
    const clean = currencyCode.trim().toUpperCase();
    const curr = ALL_CURRENCIES[clean];
    return !!curr && DEFAULT_ACTIVE_REGIONS.includes(curr.region);
  }

  defaultMessage(): string {
    return 'Currency code must be a supported 3-letter ISO code in the active region (e.g. XAF, XOF, NGN, KES, ZAR, GHS, EGP, RWF)';
  }
}

export function IsSupportedCurrency(validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [],
      validator: IsSupportedCurrencyConstraint,
    });
  };
}
