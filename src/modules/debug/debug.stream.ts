import type { Request, Response, NextFunction, RequestHandler } from 'express';
import type { EventBus } from '@/platform/event-bus';
import type { PlatformEvent } from '@/platform/types';

// Manages connected SSE clients and broadcasts events to them
export class DebugStreamHub {
  private clients = new Set<Response>();

  addClient(res: Response): void {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(':ok\n\n');
    this.clients.add(res);
  }

  removeClient(res: Response): void {
    this.clients.delete(res);
  }

  broadcast(event: { type: string; data: Record<string, unknown> }): void {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of this.clients) {
      try {
        client.write(payload);
      } catch {
        this.clients.delete(client);
      }
    }
  }

  get clientCount(): number {
    return this.clients.size;
  }
}

// Middleware that captures HTTP request metadata and broadcasts to SSE clients
export function createDebugStreamMiddleware(hub: DebugStreamHub): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const startedAt = Date.now();

    res.on('finish', () => {
      // Skip SSE stream endpoint itself to avoid infinite loop
      if (req.path === '/debug/stream') return;

      hub.broadcast({
        type: 'http',
        data: {
          method: req.method,
          path: req.path,
          status: res.statusCode,
          latencyMs: Date.now() - startedAt,
          requestId: req.requestId,
          cloudId: req.cloudId ?? null,
          timestamp: new Date().toISOString(),
        },
      });
    });

    next();
  };
}

// Subscribes to all EventBus events and broadcasts them to SSE clients
export function setupEventBusStream(eventBus: EventBus, hub: DebugStreamHub): () => void {
  const handler = async (event: PlatformEvent) => {
    hub.broadcast({
      type: 'event',
      data: {
        eventType: event.type,
        module: event.module,
        directory: event.directory,
        recordId: event.recordId ?? null,
        cloudId: event.cloudId,
        timestamp: event.timestamp.toISOString(),
      },
    });
  };

  eventBus.onAny(handler);
  return () => eventBus.offAny(handler);
}

// SSE endpoint handler
export function createStreamRoute(hub: DebugStreamHub): RequestHandler {
  return (req: Request, res: Response) => {
    hub.addClient(res);
    req.on('close', () => hub.removeClient(res));
  };
}
