import { getClaudeStages, runClaudeStage, runProjectChecks } from "./claude.js";
import { prepareCopilotProject } from "./copilot.js";

export const defaultWorkflowStages = [
  "prepare",
  "verify",
];

export async function runWorkflow(
  stages = defaultWorkflowStages,
  context = "",
  deps = {},
) {
  const allowedStages = new Set([
    ...getClaudeStages(),
    "prepare",
    "test",
    "verify",
  ]);
  for (const stage of stages) {
    if (!allowedStages.has(stage)) {
      throw new Error(`Unknown workflow stage "${stage}".`);
    }
  }
  if (stages.includes("fix") && !context.trim()) {
    throw new Error("The fix workflow stage requires --context with a bug description.");
  }

  const results = [];
  for (const stage of stages) {
    (deps.log ?? console.log)(`\n== DevFactory stage: ${stage} ==`);
    if (stage === "prepare") {
      await (deps.prepare ?? prepareCopilotProject)({
        cwd: deps.cwd ?? process.cwd(),
        log: deps.log,
      });
      results.push({ stage, completed: true });
      continue;
    }
    if (stage === "test" || stage === "verify") {
      await (deps.checks ?? runProjectChecks)(deps.cwd ?? process.cwd(), deps);
      results.push({ stage, completed: true });
      continue;
    }
    const completed = await (deps.runStage ?? runClaudeStage)(stage, context, deps);
    results.push({ stage, completed });
    if (!completed) {
      (deps.log ?? console.log)(`Workflow stopped at "${stage}" because it was cancelled.`);
      return { completed: false, results };
    }
  }

  (deps.log ?? console.log)(
    "Workflow stages finished. Review all changes and reports; no hosted resources were created and nothing was published.",
  );
  return { completed: true, results };
}
