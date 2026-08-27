import type { DomainEvent } from './domain-event';

/**
 * The Pub/Sub publish abstraction (§16). Production target is Google
 * Pub/Sub; nothing in this codebase has a GCP project to publish to, so
 * `InProcessEventPublisher` — a real, working in-memory dispatcher, not a
 * stub — is what every environment here actually uses. Swapping in a real
 * Pub/Sub-backed implementation later is a matter of writing one more class
 * against this interface, same as `SecretStore`/`ObjectStorage`.
 */
export interface EventPublisher {
  publish(event: DomainEvent): Promise<void>;
}

export type EventSubscriber = (event: DomainEvent) => void | Promise<void>;

/**
 * Dispatches synchronously to in-process subscribers and keeps a bounded
 * recent-events log for debugging/testing. Cost-control non-goals (§55)
 * explicitly rule out an always-on worker fleet for the MVP; consumers that
 * need events across process boundaries are exactly the future Pub/Sub
 * cutover this interface exists to make painless.
 */
export class InProcessEventPublisher implements EventPublisher {
  private readonly subscribers: EventSubscriber[] = [];
  private readonly recent: DomainEvent[] = [];
  private readonly maxRecent: number;

  constructor(maxRecent = 200) {
    this.maxRecent = maxRecent;
  }

  async publish(event: DomainEvent): Promise<void> {
    this.recent.push(event);
    if (this.recent.length > this.maxRecent) this.recent.shift();

    for (const subscriber of this.subscribers) {
      await subscriber(event);
    }
  }

  subscribe(subscriber: EventSubscriber): () => void {
    this.subscribers.push(subscriber);
    return () => {
      const index = this.subscribers.indexOf(subscriber);
      if (index !== -1) this.subscribers.splice(index, 1);
    };
  }

  listRecent(): readonly DomainEvent[] {
    return [...this.recent];
  }
}
