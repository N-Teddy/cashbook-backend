import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { ALL_COUNTRIES } from '../constants/countries.data';

@ValidatorConstraint({ name: 'isValidCountryCurrency', async: false })
export class IsValidCountryCurrencyConstraint implements ValidatorConstraintInterface {
  validate(currencyCode: unknown, args: ValidationArguments): boolean {
    if (typeof currencyCode !== 'string') return true;

    const [countryPropertyName] = args.constraints;
    const countryCode = (args.object as Record<string, unknown>)[countryPropertyName];
    if (!countryCode || typeof countryCode !== 'string') return true;

    const cleanCountry = countryCode.trim().toUpperCase();
    const cleanCurrency = currencyCode.trim().toUpperCase();

    const country = ALL_COUNTRIES[cleanCountry];
    if (!country) return true; // Let country validator handle unknown country

    return country.allowedCurrencies.includes(cleanCurrency);
  }

  defaultMessage(args: ValidationArguments): string {
    const [countryPropertyName] = args.constraints;
    const countryCode = (args.object as Record<string, unknown>)[countryPropertyName];
    const cleanCountry = countryCode ? String(countryCode).trim().toUpperCase() : '';
    const country = ALL_COUNTRIES[cleanCountry];

    if (country) {
      return `Currency '${args.value}' is not valid for country '${country.name}' (${country.code}). Allowed currencies: [${country.allowedCurrencies.join(', ')}]`;
    }
    return `Currency '${args.value}' is not valid for the selected country.`;
  }
}

export function IsValidCountryCurrency(
  countryPropertyName: string,
  validationOptions?: ValidationOptions,
) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [countryPropertyName],
      validator: IsValidCountryCurrencyConstraint,
    });
  };
}
