import type { PlatformEvent } from '@/platform/types';
import { createLogger } from '@/utils/logger';

type EventHandler = (event: PlatformEvent) => Promise<void>;

const log = createLogger('event-bus');

export class EventBus {
  private handlers = new Map<string, EventHandler[]>();
  private anyHandlers: EventHandler[] = [];

  on(eventType: string, handler: EventHandler): void {
    const existing = this.handlers.get(eventType) ?? [];
    existing.push(handler);
    this.handlers.set(eventType, existing);
  }

  // Subscribe to ALL events regardless of type (used by debug stream)
  onAny(handler: EventHandler): void {
    this.anyHandlers.push(handler);
  }

  offAny(handler: EventHandler): void {
    this.anyHandlers = this.anyHandlers.filter((h) => h !== handler);
  }

  off(eventType: string, handler: EventHandler): void {
    const existing = this.handlers.get(eventType);
    if (!existing) return;
    this.handlers.set(
      eventType,
      existing.filter((h) => h !== handler),
    );
  }

  async emit(event: Omit<PlatformEvent, 'timestamp'>): Promise<void> {
    const fullEvent: PlatformEvent = { ...event, timestamp: new Date() };
    const handlers = this.handlers.get(event.type) ?? [];

    log.debug(
      { eventType: event.type, module: event.module, handlerCount: handlers.length },
      'Event emitted',
    );

    // Fire-and-forget — errors logged, not propagated
    for (const handler of handlers) {
      try {
        await handler(fullEvent);
      } catch (err) {
        log.error({ err, eventType: event.type, module: event.module }, 'Event handler failed');
      }
    }

    // Catch-all handlers (debug stream, etc.)
    for (const handler of this.anyHandlers) {
      try {
        await handler(fullEvent);
      } catch (err) {
        log.error({ err, eventType: event.type }, 'Catch-all handler failed');
      }
    }
  }

  listenerCount(eventType: string): number {
    return this.handlers.get(eventType)?.length ?? 0;
  }

  clear(): void {
    this.handlers.clear();
    this.anyHandlers = [];
  }
}
