import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AppEventName } from './app-events';

@Injectable()
export class AppEventsService {
  constructor(private readonly eventEmitter: EventEmitter2) {}

  /**
   * Type-safe generic event publisher
   */
  emit<T = any>(event: AppEventName, payload: T): boolean {
    return this.eventEmitter.emit(event, payload);
  }
}
