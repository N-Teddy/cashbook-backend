import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { ALL_CURRENCIES } from '../constants/currencies.data';

export interface CurrencyAmountOptions {
  currencyField?: string;
}

@ValidatorConstraint({ name: 'isValidCurrencyAmount', async: false })
export class IsValidCurrencyAmountConstraint implements ValidatorConstraintInterface {
  validate(amount: unknown, args: ValidationArguments): boolean {
    if (typeof amount !== 'number' || Number.isNaN(amount) || amount <= 0) {
      return false;
    }

    const options: CurrencyAmountOptions = args.constraints[0] || {};
    const currencyFieldName = options.currencyField || 'currency';
    const currencyCode = (args.object as Record<string, unknown>)[currencyFieldName];

    if (!currencyCode || typeof currencyCode !== 'string') {
      return true; // Currency validation will flag missing or invalid currency
    }

    const curr = ALL_CURRENCIES[currencyCode.trim().toUpperCase()];
    if (!curr) return true;

    if (curr.decimals === 0) {
      // Must be an integer >= 1
      return amount % 1 === 0 && amount >= 1;
    }

    // Check decimal places
    const parts = amount.toString().split('.');
    if (parts[1] && parts[1].length > curr.decimals) {
      return false;
    }

    const minAmount = 10 ** -curr.decimals;
    return amount >= minAmount;
  }

  defaultMessage(args: ValidationArguments): string {
    const options: CurrencyAmountOptions = args.constraints[0] || {};
    const currencyFieldName = options.currencyField || 'currency';
    const currencyCode = (args.object as Record<string, unknown>)[currencyFieldName];
    const curr = currencyCode ? ALL_CURRENCIES[String(currencyCode).trim().toUpperCase()] : null;

    if (curr) {
      if (curr.decimals === 0) {
        return `Amount for ${curr.code} must be a whole number greater than or equal to 1 (zero-decimal currency).`;
      }
      return `Amount for ${curr.code} must be greater than or equal to ${10 ** -curr.decimals} with at most ${curr.decimals} decimal places.`;
    }
    return 'Amount must be a positive number with valid decimal precision.';
  }
}

export function IsValidCurrencyAmount(
  options?: CurrencyAmountOptions,
  validationOptions?: ValidationOptions,
) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [options || {}],
      validator: IsValidCurrencyAmountConstraint,
    });
  };
}
