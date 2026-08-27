import type { ActionType } from '../policy/action-policy';

/**
 * A typed application function (§21) — never a generic HTTP tool. The model
 * (real or mock) never calls these directly; the orchestrator does, on the
 * model's behalf, after the policy check for `actionType` passes.
 */
export interface ToolDefinition<Input, Output> {
  readonly name: string;
  readonly actionType: ActionType;
  readonly description: string;
  run(input: Input): Promise<Output>;
}

export function defineTool<Input, Output>(
  definition: ToolDefinition<Input, Output>,
): ToolDefinition<Input, Output> {
  return definition;
}
