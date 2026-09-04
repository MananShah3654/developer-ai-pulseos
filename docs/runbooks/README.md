# Operational Runbooks

Real, grounded in the actual entities and mechanisms this codebase
already ships — not generic operations boilerplate (§81, Milestone 20).

- [Failed Queues, Dead Letters, and Stuck Jobs](failed-jobs-and-dead-letters.md)
- [Model/Token Failures and Runaway Cost](token-and-cost-failures.md)
- [A Compromised or Misbehaving Connector](compromised-connector.md)
- [Coding Runtime Incident](coding-runtime-incident.md)
- [Data Deletion](data-deletion.md)

Each runbook assumes the reader has read `docs/architecture.md` for the
`§N` references it makes, and `docs/CURRENT_TASK.md`'s "Known gaps
carried forward" for what's real-but-unverified-live versus what
actually runs in this environment today.
