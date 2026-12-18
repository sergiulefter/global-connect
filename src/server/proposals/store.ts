import { isDeepStrictEqual } from "node:util";
import { asc, desc, eq, ne, sql } from "drizzle-orm";
import type { ActiveData } from "../../shared/activeData";
import type { DecisionAnswer, DecisionBody, Language, ProposalBody, ProposalListStatus } from "../../shared/api";
import type { ProposalOrigin } from "../../shared/enums";
import { DECIDED_BY, PROPOSAL_FIELDS, proposalSchema, proposalValuesSchema, type Proposal } from "../../shared/proposal";
import type { Db, DbOrTransaction } from "../db/client";
import { readActiveData } from "../db/readStore";
import * as schema from "../db/schema";
import { applyChange, newId } from "./apply";
import { newProblems } from "./result";
import { ProposalRefusal, readChange, type Change } from "./change";
import { summaryOf } from "./summary";

// Proposals in the Store: create, list and decide
// (docs/01-architecture/data-model.md and api.md).

/** A Proposal that is checked and worded, not yet stored. */
export type Draft = Change & { summary: string; source: string; reason: string; origin: ProposalOrigin };

type Row = typeof schema.proposals.$inferSelect;
/** The Store keeps `before` and `after` with their fields in an order of its own; the answer has the order of the docs. */
function ordered(entity: Row["entity"], stored: unknown) {
  const values = proposalValuesSchema.nullable().parse(stored);
  if (values === null) return null;
  return Object.fromEntries(PROPOSAL_FIELDS[entity].filter((field) => field in values).map((field) => [field, values[field]]));
}
const toProposal = (row: Row): Proposal =>
  proposalSchema.parse({
    ...row,
    before: ordered(row.entity, row.before),
    after: ordered(row.entity, row.after),
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
  });

/** `POST /api/proposals`: the form of a Talent page. `before` and `summary` come from Active Data. */
export function draftFromForm(body: ProposalBody, data: ActiveData): Draft {
  const change = readChange(body, data);
  return { ...change, summary: summaryOf(change, data, body.language), source: body.source, reason: body.reason, origin: "form" };
}

/** Stores Proposals as pending. Active Data is not touched. */
export async function storeProposals(db: Db, drafts: Draft[], now: Date): Promise<Proposal[]> {
  if (drafts.length === 0) return [];
  // One millisecond apart, the first one newest: the list, newest first, keeps the order they came in.
  const made = (index: number) => new Date(now.getTime() - index);
  const rows = drafts.map((draft, index) => ({ id: newId("prp"), ...draft, status: "pending" as const, createdAt: made(index) }));
  return (await db.insert(schema.proposals).values(rows).returning()).map(toProposal);
}

/** Newest first: pending by when they were made, decided by when they were decided. */
export async function listProposals(db: DbOrTransaction, status: ProposalListStatus): Promise<Proposal[]> {
  const { proposals } = schema;
  const rows =
    status === "pending"
      ? await db.select().from(proposals).where(eq(proposals.status, "pending")).orderBy(desc(proposals.createdAt), asc(proposals.id))
      : await db.select().from(proposals).where(ne(proposals.status, "pending")).orderBy(desc(proposals.decidedAt), asc(proposals.id));
  return rows.map(toProposal);
}

/** Active Data and the pending Proposals as they were at one moment: what a Talent page shows together. */
export async function readStoreWithPending(db: Db): Promise<{ data: ActiveData; pending: Proposal[] }> {
  return db.transaction(async (tx) => ({ data: await readActiveData(tx), pending: await listProposals(tx, "pending") }), {
    isolationLevel: "repeatable read",
    accessMode: "read only",
  });
}

/**
 * The change an approval applies, checked against Active Data as it is now.
 * A Proposal that Active Data no longer allows is stale; edited values that
 * break a rule are the fault of the request.
 */
function changeToApply(row: Row, edited: DecisionBody["after"], data: ActiveData): Change {
  const after = edited ?? proposalValuesSchema.nullable().parse(row.after);
  try {
    const change = readChange({ action: row.action, entity: row.entity, recordId: row.recordId, after }, data, edited ? "changed" : "all");
    if (row.entity === "unavailability" && row.action !== "add" && !isDeepStrictEqual(row.before, change.before)) {
      throw new ProposalRefusal("proposal_stale", "The blocked period changed");
    }
    return change;
  } catch (error) {
    if (!(error instanceof ProposalRefusal)) throw error;
    const stale = error.code === "not_found" || edited === undefined;
    throw new ProposalRefusal(stale ? "proposal_stale" : "invalid_request", error.message);
  }
}

/**
 * `POST /api/proposals/{id}/decision`. An approval, in one transaction
 * (data-model.md, "Applying an approved Proposal"): the check, the change,
 * the decision on the Proposal and the Data Version plus 1. A refusal
 * leaves everything as it was, the Proposal pending.
 *
 * @throws ProposalRefusal `not_found`, `already_decided`, `proposal_stale` or `invalid_request`.
 */
export async function decide(db: Db, id: string, body: DecisionBody, now: Date): Promise<DecisionAnswer> {
  return db.transaction(async (tx) => {
    // Decisions wait for each other on this row: two approvals never apply at once.
    const [meta] = await tx.select().from(schema.meta).for("update");
    if (meta === undefined) throw new Error("The Store has no Data Version: run `npm run db:seed`.");
    const [row] = await tx.select().from(schema.proposals).where(eq(schema.proposals.id, id)).for("update");
    if (row === undefined) throw new ProposalRefusal("not_found", `Proposal ${id} does not exist`);
    if (row.status !== "pending") throw new ProposalRefusal("already_decided", `Proposal ${id} is ${row.status}`);

    const decided = { decidedBy: DECIDED_BY, decidedAt: now };
    const saved = (set: Partial<Row>) => tx.update(schema.proposals).set(set).where(eq(schema.proposals.id, id)).returning();
    if (body.decision === "reject") {
      const [rejected] = await saved({ status: "rejected", ...decided });
      return { proposal: toProposal(rejected), dataVersion: meta.dataVersion };
    }

    const data = await readActiveData(tx);
    const change = changeToApply(row, body.after, data);
    await applyChange(tx, change, row.source, now);
    // What was written is checked too, not only what was meant to be: nothing is kept if a rule broke.
    const broken = newProblems(data, await readActiveData(tx)).filter((problem) => !isNewTalentAlone(change, problem));
    if (broken.length > 0) throw new Error(`Proposal ${id} left Active Data outside the Dataset rules: ${broken.join("; ")}`);
    // History shows what was approved: the edited values, and the values
    // the change really replaced, which another approval may have changed
    // since the Proposal was written.
    const sameAsWritten = body.after === undefined && isDeepStrictEqual(change.before, row.before);
    const shown = sameAsWritten ? {} : rewritten(change, data, body.language);
    const [approved] = await saved({ status: "approved", ...decided, ...shown });
    const [next] = await tx.update(schema.meta).set({ dataVersion: sql`${schema.meta.dataVersion} + 1` }).returning();
    return { proposal: toProposal(approved), dataVersion: next.dataVersion };
  });
}

/** data-model.md: a Talent added by a Proposal may have no Genre, Audience Segment or Project yet. */
const isNewTalentAlone = (change: Change, problem: string) =>
  change.action === "add" && change.entity === "talent" && problem.includes("has no Genre, no Audience Segment and no Project");

const rewritten = (change: Change, data: ActiveData, language: Language) => ({
  before: change.before,
  after: change.after,
  summary: summaryOf(change, data, language),
});
