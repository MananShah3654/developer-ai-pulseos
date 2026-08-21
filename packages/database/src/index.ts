/**
 * @pulseos/database
 *
 * Repository interfaces and their implementations. Business logic depends on
 * the interfaces in ./repositories/ports, never on a concrete database
 * (§6.1) — swapping Firestore for Postgres later must not touch a service.
 *
 * The Firestore implementations land in a later task of Milestone 1.
 */

export * from './in-memory/in-memory-repositories';
export * from './repositories/ports';
