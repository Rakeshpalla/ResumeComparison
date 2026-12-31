import { SCORE_GROUP_SIZE } from "./limits";
import { runPool } from "./pool";

/** Groups scored at the same time for one visitor. More would crowd out other visitors at the AI provider. */
const LANES = 3;
/** Stop after this many groups in a row with no scores: the AI is out of credit or unavailable. */
const MAX_EMPTY_GROUPS = 3;

/**
 * Score every pending resume in small groups. `scoreGroup` returns the ids that still have no score,
 * or "stop" when asking again now is pointless. When the AI is busy some resumes miss out, so the
 * failures are tried again for as long as each round still scores at least one.
 */
export async function scoreInGroups(
  pending: string[],
  scoreGroup: (ids: string[]) => Promise<string[] | "stop">,
  onScored: (count: number) => void
): Promise<{ unscored: string[] }> {
  let scored = 0;
  let empty = 0;
  let stopped = false;
  let todo = pending;

  let before = -1;
  while (todo.length > 0 && !stopped && scored > before) {
    before = scored;
    const groups: string[][] = [];
    for (let i = 0; i < todo.length; i += SCORE_GROUP_SIZE) groups.push(todo.slice(i, i + SCORE_GROUP_SIZE));
    const failed: string[] = [];
    await runPool(groups, LANES, async (group) => {
      const result = stopped ? "stop" : await scoreGroup(group);
      if (result === "stop") stopped = true;
      const left = result === "stop" ? group : result;
      failed.push(...left);
      empty = left.length === group.length ? empty + 1 : 0;
      if (empty >= MAX_EMPTY_GROUPS) stopped = true;
      if (left.length < group.length) {
        scored += group.length - left.length;
        onScored(scored);
      }
    });
    todo = failed;
  }
  return { unscored: todo };
}
