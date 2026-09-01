import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

@Injectable()
export class AppEventListener {
  private readonly logger = new Logger('DomainEvents');

  /**
   * Dynamic wildcard event listener catching ALL emitted domain events.
   * Eliminates boilerplate method definitions per event.
   */
  @OnEvent('**', { async: true })
  handleDomainEvent(payload: any, eventName: string): void {
    // Avoid logging internal NestJS framework lifecycle events
    if (typeof eventName === 'string' && eventName.startsWith('nest.')) {
      return;
    }

    this.logger.log({
      msg: `[Domain Event: ${eventName}]`,
      event: eventName,
      payload,
    });
  }
}
