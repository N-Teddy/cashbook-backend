import { BadRequestException, Injectable } from '@nestjs/common';
import { ALL_COUNTRIES, CountryDefinition } from '../constants/countries.data';
import { ALL_CURRENCIES, CurrencyDefinition } from '../constants/currencies.data';
import { DEFAULT_ACTIVE_REGIONS, WorldRegion } from '../constants/regions.constant';

@Injectable()
export class CurrencyService {
  private readonly activeRegions: WorldRegion[] = DEFAULT_ACTIVE_REGIONS;

  /**
   * Returns currently active world regions.
   */
  getActiveRegions(): WorldRegion[] {
    return [...this.activeRegions];
  }

  /**
   * Returns all countries supported under the active regions.
   */
  getSupportedCountries(): CountryDefinition[] {
    return Object.values(ALL_COUNTRIES).filter((country) =>
      this.activeRegions.includes(country.region),
    );
  }

  /**
   * Returns all currencies supported under the active regions.
   */
  getSupportedCurrencies(): CurrencyDefinition[] {
    return Object.values(ALL_CURRENCIES).filter((curr) => this.activeRegions.includes(curr.region));
  }

  /**
   * Look up country definition by ISO 3166-1 alpha-2 code (case-insensitive).
   */
  getCountry(code: string): CountryDefinition | undefined {
    if (!code) return undefined;
    return ALL_COUNTRIES[code.trim().toUpperCase()];
  }

  /**
   * Look up currency definition by ISO 4217 code (case-insensitive).
   */
  getCurrency(code: string): CurrencyDefinition | undefined {
    if (!code) return undefined;
    return ALL_CURRENCIES[code.trim().toUpperCase()];
  }

  /**
   * Checks if country is valid and in an active region.
   */
  isCountrySupported(code: string): boolean {
    const country = this.getCountry(code);
    return !!country && this.activeRegions.includes(country.region);
  }

  /**
   * Checks if currency is valid and in an active region.
   */
  isCurrencySupported(code: string): boolean {
    const currency = this.getCurrency(code);
    return !!currency && this.activeRegions.includes(currency.region);
  }

  /**
   * Checks if currency is permitted for a given country.
   */
  isValidCountryCurrency(countryCode: string, currencyCode: string): boolean {
    const country = this.getCountry(countryCode);
    if (!country || !this.activeRegions.includes(country.region)) {
      return false;
    }
    const cleanCurrency = currencyCode?.trim().toUpperCase();
    return country.allowedCurrencies.includes(cleanCurrency);
  }

  /**
   * Returns decimal places (minor units) for a given currency.
   */
  getDecimals(currencyCode: string): number {
    const currency = this.getCurrency(currencyCode);
    return currency ? currency.decimals : 2;
  }

  /**
   * Returns minimum allowable financial unit for a given currency.
   * e.g., 1 for XAF/XOF (0 decimals), 0.01 for NGN/KES (2 decimals), 0.001 for TND (3 decimals).
   */
  getMinAmount(currencyCode: string): number {
    const decimals = this.getDecimals(currencyCode);
    return decimals === 0 ? 1 : 10 ** -decimals;
  }

  /**
   * Rounds a financial amount to the currency's defined decimal places.
   */
  round(amount: number, currencyCode: string): number {
    const decimals = this.getDecimals(currencyCode);
    if (decimals === 0) {
      return Math.round(amount);
    }
    const factor = 10 ** decimals;
    return Math.round((amount + Number.EPSILON) * factor) / factor;
  }

  /**
   * Validates that the amount does not exceed the currency's decimal precision.
   */
  validateAmountPrecision(amount: number, currencyCode: string): boolean {
    const decimals = this.getDecimals(currencyCode);
    if (decimals === 0) {
      return amount % 1 === 0;
    }
    const parts = amount.toString().split('.');
    return !parts[1] || parts[1].length <= decimals;
  }

  /**
   * Formats a financial amount with proper locale, separators, and symbol.
   */
  format(amount: number, currencyCode: string, localeOrCountry?: string): string {
    const cleanCurrency = currencyCode?.trim().toUpperCase();
    const currency = this.getCurrency(cleanCurrency);
    let locale = 'en-US';

    if (localeOrCountry) {
      const country = this.getCountry(localeOrCountry);
      locale = country ? country.locale : localeOrCountry;
    }

    const decimals = currency ? currency.decimals : 2;

    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: cleanCurrency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount);
  }

  /**
   * Asserts country code is valid and supported, otherwise throws BadRequestException.
   */
  assertValidCountry(code: string): void {
    if (!this.isCountrySupported(code)) {
      const supported = this.getSupportedCountries()
        .map((c) => c.code)
        .join(', ');
      throw new BadRequestException(
        `Country code '${code}' is invalid or not supported in the active regions. Supported countries: [${supported}]`,
      );
    }
  }

  /**
   * Asserts currency code is valid and supported, otherwise throws BadRequestException.
   */
  assertValidCurrency(code: string): void {
    if (!this.isCurrencySupported(code)) {
      const supported = this.getSupportedCurrencies()
        .map((c) => c.code)
        .join(', ');
      throw new BadRequestException(
        `Currency code '${code}' is invalid or not supported in the active regions. Supported currencies: [${supported}]`,
      );
    }
  }

  /**
   * Asserts country and currency match.
   */
  assertValidCountryCurrency(countryCode: string, currencyCode: string): void {
    this.assertValidCountry(countryCode);
    this.assertValidCurrency(currencyCode);

    if (!this.isValidCountryCurrency(countryCode, currencyCode)) {
      const country = this.getCountry(countryCode);
      throw new BadRequestException(
        `Currency '${currencyCode}' is not valid for country '${country?.name || countryCode}'. Allowed currencies: [${country?.allowedCurrencies.join(', ')}]`,
      );
    }
  }

  /**
   * Asserts amount meets precision and minimum rules for currency.
   */
  assertValidAmount(amount: number, currencyCode: string): void {
    if (amount <= 0) {
      throw new BadRequestException('Transaction amount must be strictly greater than 0.');
    }

    const decimals = this.getDecimals(currencyCode);
    if (!this.validateAmountPrecision(amount, currencyCode)) {
      throw new BadRequestException(
        `Amount ${amount} is invalid for currency '${currencyCode}'. Allowed decimal precision is ${decimals}.`,
      );
    }

    const min = this.getMinAmount(currencyCode);
    if (amount < min) {
      throw new BadRequestException(
        `Amount ${amount} is below the minimum allowable amount (${min}) for currency '${currencyCode}'.`,
      );
    }
  }
}
