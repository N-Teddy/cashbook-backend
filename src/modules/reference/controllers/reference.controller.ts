import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CountryDefinition } from '../constants/countries.data';
import { CurrencyDefinition } from '../constants/currencies.data';
import { WorldRegion } from '../constants/regions.constant';
import { CurrencyService } from '../services/currency.service';

@ApiTags('Reference Data')
@Controller('reference')
export class ReferenceController {
  constructor(private readonly currencyService: CurrencyService) {}

  @Get('countries')
  @ApiOperation({
    summary: 'Get supported countries',
    description:
      'Returns a list of supported countries in active regions (defaults to Africa), including currency mappings, calling codes, and flags.',
  })
  @ApiQuery({
    name: 'all',
    required: false,
    type: Boolean,
    description: 'If true, returns all known countries across all global regions',
  })
  @ApiResponse({ status: 200, description: 'List of supported countries' })
  getCountries(@Query('all') all?: string): CountryDefinition[] {
    if (all === 'true') {
      return Object.values(this.currencyService.getSupportedCountries());
    }
    return this.currencyService.getSupportedCountries();
  }

  @Get('currencies')
  @ApiOperation({
    summary: 'Get supported currencies',
    description:
      'Returns a list of supported currencies in active regions (defaults to Africa), including minor unit decimals, symbols, and formatting metadata.',
  })
  @ApiResponse({ status: 200, description: 'List of supported currencies' })
  getCurrencies(): CurrencyDefinition[] {
    return this.currencyService.getSupportedCurrencies();
  }

  @Get('regions')
  @ApiOperation({
    summary: 'Get active regions',
    description: 'Returns active region configurations and available world regions.',
  })
  @ApiResponse({ status: 200, description: 'Active and available regions' })
  getRegions(): { activeRegions: WorldRegion[]; allRegions: WorldRegion[] } {
    return {
      activeRegions: this.currencyService.getActiveRegions(),
      allRegions: Object.values(WorldRegion),
    };
  }
}
