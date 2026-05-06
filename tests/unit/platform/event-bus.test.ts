import { EventBus } from '@/platform/event-bus';
import type { PlatformEvent } from '@/platform/types';

function makeEvent(overrides: Partial<PlatformEvent> = {}): PlatformEvent {
  return {
    type: 'entity.created',
    module: 'crm',
    directory: 'companies',
    cloudId: 'test-cloud',
    timestamp: new Date(),
    ...overrides,
  };
}

describe('EventBus', () => {
  let bus: EventBus;

  beforeEach(() => {
    bus = new EventBus();
  });

  describe('on() and emit()', () => {
    it('calls handler when matching event is emitted', async () => {
      const handler = jest.fn();
      bus.on('entity.created', handler);

      await bus.emit({ type: 'entity.created', module: 'crm', directory: 'companies', cloudId: 'c1' });

      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'entity.created', module: 'crm' }),
      );
    });

    it('adds timestamp automatically', async () => {
      const handler = jest.fn();
      bus.on('entity.created', handler);

      await bus.emit({ type: 'entity.created', module: 'crm', directory: 'x', cloudId: 'c1' });

      const event = handler.mock.calls[0][0] as PlatformEvent;
      expect(event.timestamp).toBeInstanceOf(Date);
    });

    it('does not call handler for non-matching event type', async () => {
      const handler = jest.fn();
      bus.on('entity.deleted', handler);

      await bus.emit({ type: 'entity.created', module: 'crm', directory: 'x', cloudId: 'c1' });

      expect(handler).not.toHaveBeenCalled();
    });

    it('calls multiple handlers for same event type', async () => {
      const h1 = jest.fn();
      const h2 = jest.fn();
      bus.on('entity.created', h1);
      bus.on('entity.created', h2);

      await bus.emit({ type: 'entity.created', module: 'crm', directory: 'x', cloudId: 'c1' });

      expect(h1).toHaveBeenCalledTimes(1);
      expect(h2).toHaveBeenCalledTimes(1);
    });
  });

  describe('off()', () => {
    it('removes a specific handler', async () => {
      const handler = jest.fn();
      bus.on('entity.created', handler);
      bus.off('entity.created', handler);

      await bus.emit({ type: 'entity.created', module: 'crm', directory: 'x', cloudId: 'c1' });

      expect(handler).not.toHaveBeenCalled();
    });

    it('does not affect other handlers', async () => {
      const h1 = jest.fn();
      const h2 = jest.fn();
      bus.on('entity.created', h1);
      bus.on('entity.created', h2);
      bus.off('entity.created', h1);

      await bus.emit({ type: 'entity.created', module: 'crm', directory: 'x', cloudId: 'c1' });

      expect(h1).not.toHaveBeenCalled();
      expect(h2).toHaveBeenCalledTimes(1);
    });
  });

  describe('error handling', () => {
    it('continues calling other handlers when one throws', async () => {
      const failing = jest.fn().mockRejectedValue(new Error('boom'));
      const succeeding = jest.fn();
      bus.on('entity.created', failing);
      bus.on('entity.created', succeeding);

      await bus.emit({ type: 'entity.created', module: 'crm', directory: 'x', cloudId: 'c1' });

      expect(failing).toHaveBeenCalledTimes(1);
      expect(succeeding).toHaveBeenCalledTimes(1);
    });

    it('does not throw when handler fails', async () => {
      bus.on('entity.created', jest.fn().mockRejectedValue(new Error('boom')));

      await expect(
        bus.emit({ type: 'entity.created', module: 'crm', directory: 'x', cloudId: 'c1' }),
      ).resolves.toBeUndefined();
    });
  });

  describe('listenerCount()', () => {
    it('returns 0 for unknown event type', () => {
      expect(bus.listenerCount('unknown')).toBe(0);
    });

    it('returns correct count', () => {
      bus.on('entity.created', jest.fn());
      bus.on('entity.created', jest.fn());
      bus.on('entity.deleted', jest.fn());

      expect(bus.listenerCount('entity.created')).toBe(2);
      expect(bus.listenerCount('entity.deleted')).toBe(1);
    });
  });

  describe('clear()', () => {
    it('removes all handlers', async () => {
      const handler = jest.fn();
      bus.on('entity.created', handler);
      bus.clear();

      await bus.emit({ type: 'entity.created', module: 'crm', directory: 'x', cloudId: 'c1' });

      expect(handler).not.toHaveBeenCalled();
      expect(bus.listenerCount('entity.created')).toBe(0);
    });
  });
});
