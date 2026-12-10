/**
 * What the mascot says about a control, as opposed to a value.
 *
 * Deliberately separate from MASCOT_GLOSSARY. "What is this number" and "what will this
 * do" are different questions: a glossary entry describes something that already
 * happened, an action entry describes something that has not happened yet and what it
 * will cost. Mixing verbs into a noun glossary muddies both.
 *
 * THE RULE THAT MAKES AN ENTRY WORTH HAVING: never restate the label. A button already
 * says "Stop run"; the reader is resting on it because they want to know whether the work
 * so far survives. Every body here names a CONSEQUENCE — what changes, what is kept, what
 * is discarded, and what is not affected. An entry that only expands the label into a
 * sentence is worse than the silence it replaced, because it costs a hover to learn
 * nothing.
 *
 * DAR-UI-167. Keys are stable kebab ids (the AppContentEntry contentKey, so an admin's edit is stored under one). Never
 * rename a shipped id: a renamed key strands the prod edit on the old row until a migration carries it. An entry answers
 * the controls whose `data-testid` it claims in `controls`, whatever they read now, so a copy or icon change keeps its
 * answer; `names` (the accessible name, normalised: aria-label, else title, else the text it shows) is the fallback for a
 * control with no claimed id, and picks the entry when one id carries several by state ("Cancel run" / "Stopping run…").
 * A renamed button with no id still fails the coverage test in mascotActions.spec.ts rather than going quietly dead.
 */
import { dataAction, editFor } from './mascotContentState'

export interface ActionEntry {
  /** The control's own name, as the bubble leads with it. */
  title: string
  /** One sentence on what it does to the world. Under thirty words, starts lowercase. */
  body: string
}

/** A bundled entry for named controls (DAR-UI-167). */
export interface ControlAction extends ActionEntry {
  /** The control's accessible names, normalised: the fallback, and the pick when one id carries several entries. */
  names: readonly string[]
  /** The `data-testid`s of the controls it answers. */
  controls?: readonly string[]
}

export const MASCOT_ACTIONS: Readonly<Record<string, ControlAction>> = Object.freeze({
  /* ── Starting and stopping runs ─────────────────────────────────────────────── */
  'run-ruleset': {
    names: ['run ruleset'],
    controls: ['ruleset-manager-run-ruleset'],
    title: 'Run ruleset',
    body: 'starts a run now, against the rule set as it stands. Editing the rules afterwards will not change what this run compared.',
  },
  'run-automation-now': {
    names: ['run routine now'],
    controls: ['automation-run-now-action'],
    title: 'Run routine now',
    body: 'fires it immediately and leaves the schedule alone — the next scheduled run still happens on time.',
  },
  'cancel-run': {
    names: ['cancel run'],
    controls: ['run-result-cancel'],
    title: 'Cancel run',
    body: 'asks to stop a run that is still going. It asks again before anything is thrown away.',
  },
  'stop-run': {
    names: ['stop run'],
    title: 'Stop run',
    body: 'confirms it. Everything the run has done so far is discarded and there is no resume — the next attempt starts over.',
  },
  'stopping-run': {
    names: ['stopping run…'],
    controls: ['run-result-cancel'],
    title: 'Stopping run',
    body: 'the cancel is already in flight. The run ends wherever it got to.',
  },
  'keep-running': {
    names: ['keep running'],
    title: 'Keep running',
    body: 'backs out of the cancel. Nothing was stopped and the run carries on.',
  },
  'notify-me': {
    names: ['notify me'],
    title: 'Notify me',
    body: 'sends one message to a chat space when this run finishes, so nobody has to sit and watch it.',
  },

  /* ── Reading a result ───────────────────────────────────────────────────────── */
  'download-saved-result': {
    names: ['download saved result'],
    controls: ['run-result-download'],
    title: 'Download saved result',
    body: 'the result file exactly as the run wrote it — not a re-export of the rows currently filtered on screen.',
  },
  retrying: {
    names: ['retrying…'],
    controls: ['run-result-retry-button'],
    title: 'Retrying',
    body: 'the retry is already on its way. The page catches up when the run lands, so there is nothing more to press.',
  },
  // DAR-UI-172: column 1's head on the run page.
  'list-run-by-rule': {
    names: ['rule'],
    controls: ['run-result-by-rule'],
    title: 'Rule',
    body: 'lists this run by the rule each record broke instead of by what it means. Press it again to go back.',
  },
  'clear-record-search': {
    names: ['clear record search'],
    controls: ['diff-details-search-clear'],
    title: 'Clear record search',
    body: 'empties the box and puts every record back in the table. Nothing is re-run.',
  },

  /* ── Conclusions (DAR-UI-044) ───────────────────────────────────────────────── */
  'show-evidence': {
    names: ['show evidence'],
    title: 'Show evidence',
    body: 'opens what each system held for this record and the checks that named it — as the run saw them, not as they stand now.',
  },
  'hide-evidence': {
    names: ['hide evidence'],
    title: 'Hide evidence',
    body: 'folds it away. Only one row opens at a time, so opening another would have closed this one anyway.',
  },
  'stop-flagging-in-rules-board': {
    names: ['leave these out ›'],
    title: 'Leave these out',
    body: "opens the run's filters with this one filled in. Nothing changes until you save it there, and only future runs skip records like this.",
  },
  'keep-flagging': {
    names: ['keep reporting them'],
    title: 'Keep reporting them',
    body: 'hides the question for now and records nothing. The same findings, and the same question, come back on the next run.',
  },
  'raw-record': {
    names: ['raw record ›'],
    title: 'Raw record',
    body: 'the record exactly as the run extracted it — the ground truth under the conclusion, useful when the conclusion itself looks wrong.',
  },
  all: {
    names: ['all'],
    title: 'All',
    body: 'drops the rule filter, so every difference is listed again whichever rule found it.',
  },
  'expand-run-steps': {
    names: ['expand run steps'],
    title: 'Expand run steps',
    body: 'shows each stage of the run and how it ended. A failed step explains a count below it better than the count does.',
  },
  'collapse-run-steps': {
    names: ['collapse run steps'],
    title: 'Collapse run steps',
    body: 'folds the timeline away. It keeps updating underneath while a run is still going.',
  },
  'expand-rule-selector': {
    names: ['expand rule selector'],
    title: 'Expand rule selector',
    body: 'lists the rules that found differences, so the table can be narrowed to one of them.',
  },
  'collapse-rule-selector': {
    names: ['collapse rule selector'],
    title: 'Collapse rule selector',
    body: 'folds the list away. Whichever rule filter is on stays on.',
  },
  'load-more': {
    names: ['more...'],
    controls: ['flowchart-history-more', 'run-history-more', 'schema-library-more'],
    title: 'More',
    body: 'fetches the next page of older results. Nothing already on screen is replaced.',
  },
  // DAR-UI-043. Home's family sections cap at six tiles and label the rest "3 more", so the
  // button name varies with the count and lands here as the bare word. Different act from
  // "More..." above: nothing is fetched, the group simply stops hiding its own runs.
  more: {
    names: ['more'],
    title: 'More',
    body: 'shows the rest of the runs in this group. They were already loaded, just folded away.',
  },
  loading: {
    names: ['loading…'],
    controls: ['run-history-more'],
    title: 'Loading',
    body: 'the next page is on its way. It will be added below what is already here.',
  },

  /* ── Editing a saved run ────────────────────────────────────────────────────── */
  // DAR-UI-128: the Ruleset manager's pairing fact opens run setup; each section's pencil opens the rules board.
  'edit-run-setup': {
    names: ['edit run setup'],
    title: 'Edit run setup',
    body: 'changes the sources, schemas and primary IDs. Finished runs keep the setup they ran with; this affects the next one.',
  },
  'edit-rules': {
    names: ['edit rules'],
    controls: ['ruleset-manager-edit-rules'],
    title: 'Edit rules',
    body: 'opens the board where fields are paired and exclusions set. It takes effect from the next run, never on a finished one.',
  },
  'edit-filters': {
    names: ['edit filters'],
    controls: ['ruleset-manager-edit-filters'],
    title: 'Edit filters',
    body: 'opens the rules board; double-click a field there to set what its source leaves out as it pulls. From the next run on.',
  },
  'run-settings': {
    names: ['run settings'],
    controls: ['flowchart-settings', 'run-history-open-settings', 'run-result-open-settings', 'run-workflow-open-settings'],
    title: 'Run settings',
    body: 'opens the saved run behind this history. Changing it changes what future runs compare and leaves every past one alone.',
  },
  // DAR-UI-063. An audit's own play and gear, beside its name.
  'run-audit': {
    names: ['run audit'],
    controls: ['audit-run-button'],
    title: 'Run audit',
    body: 'asks which days, then runs every check of this audit over them. Findings land as each check finishes; nothing waits for the morning run.',
  },
  // DAR-UI-138: the query page's Data step and its popup.
  'add-data': {
    names: ['add data'],
    controls: ['script-read-add'],
    title: 'Add data',
    body: 'opens Data to add one more read. The script gets it as another input, and nothing is saved until you save.',
  },
  'read-as-json': {
    names: ['read as json'],
    controls: ['script-read-json-toggle'],
    title: 'Read as JSON',
    body: 'shows the read as the JSON it is saved as. An edit there changes the same read the sentence above shows.',
  },
  'add-a-condition': {
    names: ['add a condition'],
    controls: ['query-data-condition-add'],
    title: 'Add a condition',
    body: 'adds one more line under Only. Every line must hold, so each one leaves fewer rows for the script.',
  },
  'closed-findings-too': {
    names: ['closed findings too'],
    title: 'Closed findings too',
    body: 'reads findings already closed as well as open ones. Off, the read keeps only the findings still open.',
  },
  // DAR-UI-064. The audit authoring editors.
  'add-statement': {
    names: ['add statement'],
    controls: ['audit-check-add-link'],
    title: 'Add statement',
    body: 'links this check to one more statement. One run often proves several: returns against credit memos covers R4, R7 and R8 at once.',
  },
  money: {
    names: ['money'],
    controls: ['audit-check-money-toggle'],
    title: 'Money',
    body: 'say the expected and actual amounts are money, in which currency, and where each comes from. Findings then show the difference to the cent.',
  },
  'new-conclusion': {
    names: ['new conclusion'],
    title: 'New conclusion',
    body: 'a new top-level answer, tried after the ones above it. Pick which rows it applies to, then the conditions that prove it.',
  },
  'new-conclusion-code': {
    names: ['new conclusion code'],
    controls: ['conclusions-editor-new-code'],
    title: 'New conclusion code',
    body: 'names a new answer for your findings, e.g. \'RMA still open\'. It is yours alone: no other company sees it.',
  },
  'add-conclusion-code': {
    names: ['add conclusion code'],
    controls: ['conclusions-editor-new-code-add'],
    title: 'Add conclusion code',
    body: 'makes the code now and picks it here. The conclusion itself keeps it only once you save.',
  },
  'done-with-this-line': {
    names: ['done with this line'],
    title: 'Done with this line',
    body: 'closes the edit row and reads the line as a sentence. Nothing is saved until Save conclusions.',
  },
  'delete-conclusion': {
    names: ['delete conclusion'],
    controls: ['conclusions-editor-delete'],
    title: 'Delete conclusion',
    body: 'takes it off the list. Once you save, rows it named fall to the conclusions below it, or to Unexplained.',
  },
  // DAR-UI-135: the conclusions edit page.
  'edit-conclusions': {
    names: ['edit conclusions'],
    controls: ['ruleset-manager-edit-conclusions'],
    title: 'Edit conclusions',
    body: 'opens the conclusions page: add, reorder and change what each row is concluded to be. Kept with Save conclusions, and applies from the next run.',
  },
  'set-up-conclusions': {
    names: ['set up conclusions'],
    controls: ['ruleset-manager-edit-conclusions'],
    title: 'Set up conclusions',
    body: 'opens the conclusions page to name what each finding of this run is. Until then every finding shows as Unexplained. Applies from the next run.',
  },
  'add-conclusion': {
    names: ['add conclusion'],
    controls: ['conclusions-editor-add'],
    title: 'Add conclusion',
    body: 'a new one at the bottom, tried after those above it. It opens with its first line ready to fill.',
  },
  'add-a-line': {
    names: ['add a line'],
    controls: ['conclusions-editor-add-line'],
    title: 'Add a line',
    body: 'one more condition for this conclusion. Every line must hold before it names a row.',
  },
  'move-conclusion-up': {
    names: ['move conclusion up'],
    controls: ['conclusions-editor-move-up'],
    title: 'Move up',
    body: 'tries this conclusion one place sooner. First match wins, so it can take rows from the one above. Kept with Save conclusions.',
  },
  'move-conclusion-down': {
    names: ['move conclusion down'],
    controls: ['conclusions-editor-move-down'],
    title: 'Move down',
    body: 'tries this conclusion one place later, so the one below gets the first chance at rows both fit. Kept with Save conclusions.',
  },
  'open-conclusion-unexplained': {
    names: ['open conclusion unexplained'],
    title: 'Unexplained',
    body: 'what a finding no conclusion names shows as: Shown, or Expected. It always comes last and cannot be moved or deleted.',
  },
  'save-conclusions': {
    names: ['save conclusions'],
    title: 'Save conclusions',
    body: 'sends the whole list at once: every conclusion, its place and Unexplained. One refusal and nothing changes. Applies from the next run.',
  },
  'cancel-changes': {
    names: ['cancel changes'],
    title: 'Cancel changes',
    body: 'puts the list back as it was last saved. You stay here; nothing saved is touched.',
  },
  'back-to-the-run': {
    names: ['back to the run'],
    controls: ['conclusions-editor-back'],
    title: 'Back to the run',
    body: 'returns to the run page. With changes waiting it asks first, and leaving drops them.',
  },
  'add-child-conclusion': {
    names: ['add child conclusion'],
    title: 'Add child conclusion',
    body: 'refines a conclusion once it holds: a cancelled return with an open RMA, and then whether that RMA is still waiting for its receipt. Three levels deep at most.',
  },
  'add-condition': {
    names: ['add condition'],
    title: 'Add condition',
    body: 'every condition of a conclusion must hold. Say what it checks in words: that line is what a finding shows as its proof.',
  },
  'add-match-rule': {
    names: ['add match rule'],
    controls: ['netsuite-query-add-match-rule'],
    title: 'Add match rule',
    body: 'narrows the query inside NetSuite, so only the records you mean ever leave it. A wrong value does not fail; it reads a different population, so preview first.',
  },
  'add-column': {
    names: ['add column'],
    controls: ['netsuite-query-add-field'],
    title: 'Add column',
    body: 'one field of each record: a column, one function with a name (ABS(foreigntotal) AS amount), or a macro like ACCOUNT_USED(42065).',
  },
  preview: {
    names: ['preview'],
    controls: ['netsuite-query-preview'],
    title: 'Preview',
    body: 'runs the query against NetSuite for one day and shows the first rows and the exact SQL. Nothing is saved; it is how a typo shows before it becomes a run.',
  },
  'add-check': {
    names: ['add check'],
    controls: ['audit-settings-add-check'],
    title: 'Add check',
    body: 'ties a run to this statement: which of its rows break it, who fixes them and where. The audit schedules the run on its next play.',
  },
  'audit-settings': {
    names: ['audit settings'],
    controls: ['audit-settings-button'],
    title: 'Audit settings',
    body: 'the name, the daily schedule all its checks share, and each statement in its own words. A statement turned off drops out and stops raising findings.',
  },
  // DAR-UI-078. Making an audit in the app.
  'new-statement': {
    names: ['new statement'],
    controls: ['audit-settings-new-open'],
    title: 'New statement',
    body: 'one more thing this audit must find true, in your words. Saving codes it the next R number; it raises nothing until a check is added to it.',
  },
  'save-check': {
    names: ['save check'],
    title: 'Save check',
    body: 'adds the check to the statements it names, then goes back to this one. The audit schedules its run on the next play.',
  },
  'create-audit': {
    names: ['create audit'],
    title: 'Create audit',
    body: 'makes the audit with no statements yet and opens its settings, where statements and their checks go. Nothing runs until a check is added.',
  },
  // DAR-UI-063. The audit settings page.
  'daily-schedule': {
    names: ['daily schedule'],
    title: 'Daily schedule',
    body: 'pauses or resumes every check of this audit, saved on the click. A paused check keeps its findings; it just stops looking for new ones.',
  },
  // DAR-UI-159. Config history moved here from Tenant Settings: it versions the audit setup, and only audits have one.
  'config-history': {
    names: ['config history'],
    controls: ['audit-settings-config-history'],
    title: 'Config history',
    body: 'every saved version of this tenant’s audit setup, all its audits together. Restore one to put it back; finished runs keep their results.',
  },
  'back-to-audit-settings': {
    names: ['back to audit settings'],
    controls: ['config-history-back'],
    title: 'Back to audit settings',
    body: 'the audit you came from. Keeping or restoring a version here was saved when you did it.',
  },
  'back-to-runs': {
    names: ['back to runs'],
    controls: ['config-history-back'],
    title: 'Back to runs',
    body: 'the saved runs and audits on this tenant. Keeping or restoring a version here was saved when you did it.',
  },
  // DAR-UI-127.
  'back-to-the-audit': {
    names: ['back to the audit'],
    controls: ['audit-settings-back'],
    title: 'Back to the audit',
    body: 'its report, on the morning it was showing. Every change here was saved as it was made, so nothing is left behind.',
  },
  'delete-run': {
    names: ['delete run'],
    controls: ['flowchart-delete', 'ruleset-manager-delete-run'],
    title: 'Delete run',
    body: 'removes the saved setup for good. Results it already produced stay where they are; nothing new can be run from it.',
  },
  'view-auth-info-for-source-1': {
    names: ['view auth info for source 1'],
    title: 'Source 1 connection',
    body: 'shows which connection and endpoint this side pulls from. Read-only — nothing here changes the run.',
  },
  'view-auth-info-for-source-2': {
    names: ['view auth info for source 2'],
    title: 'Source 2 connection',
    body: 'the same for the other side. Read-only — nothing here changes the run.',
  },

  /* ── The rules board ────────────────────────────────────────────────────────── */
  'add-pre-action': {
    names: ['add pre-action'],
    controls: ['ruleset-rule-add-pre-action'],
    title: 'Add pre-action',
    body: 'a step applied to both values before they are compared — trimming or lowercasing, so a cosmetic difference stops being one.',
  },
  'delete-pre-action': {
    names: ['delete pre-action'],
    title: 'Delete pre-action',
    body: 'the values go back to being compared raw, so differences this was hiding will start being reported.',
  },
  'delete-rule': {
    names: ['delete rule'],
    controls: ['ruleset-rule-delete'],
    title: 'Delete rule',
    body: 'removes this pairing. Both fields stay on their sides; they simply stop being compared to each other.',
  },
  'delete-filter': {
    names: ['delete filter'],
    controls: ['ruleset-exclusion-delete'],
    title: 'Delete filter',
    body: 'the source stops filtering at the pull, so every record it was holding back arrives and can start showing up as differences.',
  },
  // Keyed on the words themselves rather than on a control name, because the same two phrases
  // appear in three places: the mode dropdown's trigger, its options, and the sr-only text on a
  // pill that already carries a filter. One answer serves all three.
  'exclude-these-values': {
    names: ['exclude these values'],
    title: 'Exclude these values',
    body: 'the source leaves out records whose value is one you listed. A record carrying no value for this field is kept.',
  },
  'excludes-values': {
    names: ['excludes values'],
    title: 'Excludes values',
    body: 'the source leaves out records whose value is one you listed. A record carrying no value for this field is kept.',
  },
  'only-these-values': {
    names: ['only these values'],
    title: 'Only these values',
    body: 'the source keeps records whose value is one you listed and drops the rest — including any record carrying no value for this field at all.',
  },
  operator: {
    names: ['operator'],
    controls: ['ruleset-term-operator'],
    title: 'Operator',
    body: 'what this rule does to the two values it was given. Equality is the default; the others exist for the cases it gets wrong.',
  },
  sequence: {
    names: ['sequence'],
    controls: ['ruleset-term-sequence'],
    title: 'Sequence',
    body: 'the order rules run in. It matters only where one rule’s pre-actions change what a later one sees.',
  },
  'pre-actions': {
    names: ['pre actions'],
    controls: ['ruleset-term-pre-actions'],
    title: 'Pre Actions',
    body: 'the steps applied to both values before this rule compares them. They change the comparison, never the stored record.',
  },

  /* ── The run flowchart (DAR-UI-048) ─────────────────────────────────────────── */
  'run-chart': {
    names: ['run chart'],
    title: 'Run chart',
    body: 'starts every question over the window beside it, parent first. Each question is still its own rule run, with its own result.',
  },
  'add-question': {
    names: ['add question'],
    controls: ['flowchart-add-top'],
    title: 'Add question',
    body: 'puts a question at the top of the chart. It asks about every record its rule fetches, not only the ones another question passed.',
  },
  'add-next-question': {
    names: ['add next question'],
    title: 'Add next question',
    body: 'opens a question that sees only the records this one answered yes for. Nothing already saved changes.',
  },
  'ask-why': {
    names: ['ask why'],
    title: 'Ask why',
    body: 'explains a finding: the new question sees only the records this one answered no for. The finding keeps its count.',
  },
  'save-question': {
    names: ['save question'],
    title: 'Save question',
    body: 'keeps it in the chart. The next run asks it; runs that already finished are not re-asked.',
  },
  'close-question-editor': {
    names: ['close question editor'],
    controls: ['flowchart-editor-cancel'],
    title: 'Close',
    body: 'leaves the question as it was saved. Anything typed since is dropped.',
  },
  'back-to-run': {
    names: ['back to run'],
    controls: ['flowchart-back', 'run-result-back-to-lifecycle'],
    title: 'Back to the run',
    body: 'returns to this lifecycle’s page: its most recent result and the ones before. This result stays where it is.',
  },
  'back-to-home': {
    names: ['back to home'],
    title: 'Back to Home',
    body: 'returns to every saved run, Sync and Lifecycle alike. A run in progress keeps going; its questions finish without this page.',
  },
  'import-netsuite-checks': {
    names: ['import netsuite checks'],
    controls: ['dashboard-import-netsuite-checks'],
    title: 'Import NetSuite Checks',
    body: 'turns each NetSuite check not yet in a Lifecycle run into a question under a start that lists its records. Safe to repeat.',
  },
  'add-filter': {
    names: ['add filter'],
    controls: ['lifecycle-settings-add-filter'],
    title: 'Add filter',
    body: 'leaves some of the starting records out of the whole lifecycle, by a field NetSuite holds on them. A left-out record is in no place at all.',
  },
  'add-this-filter': {
    names: ['add this filter'],
    controls: ['lifecycle-settings-add-rule'],
    title: 'Add',
    body: 'puts the filter on the line. Nothing is saved until Save; the next run is the first to use it.',
  },
  'add-this-exception': {
    names: ['add this exception'],
    controls: ['lifecycle-settings-add-exception'],
    title: 'Add',
    body: 'puts the exception on the gap into this stage. Nothing is saved until Save; the next run is the first to use it.',
  },
  'stop-editing': {
    names: ['stop editing'],
    title: 'Stop editing',
    body: 'closes the row and leaves the line as it read. Rules already on the line stay as they are.',
  },
  'change-this-filter': {
    names: ['change this filter'],
    controls: ['lifecycle-settings-add-rule'],
    title: 'Change',
    body: 'puts the changed filter back on its line. Nothing is saved until Save; the next run is the first to use it.',
  },
  'change-this-exception': {
    names: ['change this exception'],
    controls: ['lifecycle-settings-add-exception'],
    title: 'Change',
    body: 'puts the changed exception back on its line. Nothing is saved until Save; the next run is the first to use it.',
  },
  'add-finding': {
    names: ['add finding'],
    title: 'Add finding',
    body: 'flags records that reached this stage and whose field matches, like Items Backordered more than 0. It is a finding of its own, beside where records stop.',
  },
  'add-this-finding': {
    names: ['add this finding'],
    controls: ['lifecycle-settings-add-written'],
    title: 'Add',
    body: 'puts the finding under the stage. Nothing is saved until Save; the next run is the first to ask it.',
  },
  'show-a-field': {
    names: ['show a field'],
    controls: ['lifecycle-settings-show-field'],
    title: 'Show a field',
    body: 'adds a field NetSuite holds, like HC Order Id or eTail Order Id, to every record this lifecycle finds, beside its order, date, status, customer, total, shipping method and reference.',
  },
  'show-this-field': {
    names: ['show this field'],
    controls: ['lifecycle-settings-add-detail'],
    title: 'Add',
    body: 'puts the field on the line. Records found by the next run show it; runs already made keep what they showed.',
  },
  'add-exception': {
    names: ['add exception'],
    title: 'Add exception',
    body: 'says a stage is not expected of some records: Store Pickup orders never ship, so they count as past Fulfillment rather than stuck before it.',
  },
  'add-rule': {
    names: ['add rule'],
    title: 'Add Rule',
    body: 'leaves records out by a field NetSuite holds on them, a sales channel say, picked from what the account actually has.',
  },
  'delete-question': {
    names: ['delete question'],
    controls: ['flowchart-editor-delete'],
    title: 'Delete question',
    body: 'takes it off the chart. Its rule and its past results stay. A question with questions under it has to lose those first.',
  },

  /* ── The run window ─────────────────────────────────────────────────────────── */
  start: {
    names: ['start'],
    title: 'Start',
    body: 'the first moment this run reaches back to. A record dated just before it looks missing even when both systems hold it.',
  },
  end: {
    names: ['end'],
    title: 'End',
    body: 'the last moment it reaches. Anything after it is outside the run and cannot be compared, only missed.',
  },
  'show-next-month': {
    names: ['show next month'],
    title: 'Show next month',
    body: 'moves the calendar only. The window does not change until you pick a day.',
  },
  'show-previous-month': {
    names: ['show previous month'],
    title: 'Show previous month',
    body: 'moves the calendar only. The window does not change until you pick a day.',
  },

  /* ── Automations ────────────────────────────────────────────────────────────── */
  'delete-automation': {
    names: ['delete routine'],
    controls: ['automation-delete-action'],
    title: 'Delete routine',
    body: 'stops the schedule for good. Every run it already made is kept and stays readable.',
  },
  dismiss: {
    names: ['dismiss'],
    controls: ['mascot-warning-dismiss'],
    title: 'Dismiss',
    body: 'quiets the warning for this visit only. Nothing is fixed and nothing is remembered — it comes back next time the page loads.',
  },
  // The warning popup's pager, beside its Dismiss.
  'next-warning': {
    names: ['next ›'],
    controls: ['mascot-warning-next'],
    title: 'Next',
    body: 'moves to the next thing standing. It does not answer this one — the warning you are on is still there when you come back round.',
  },
  sync: {
    names: ['sync'],
    controls: ['automation-edit-sync'],
    title: 'Sync',
    body: 'copies the saved run’s current setup into this routine. What it compares changes from the next run onward.',
  },
  'sync-now': {
    names: ['sync now'],
    title: 'Sync now',
    body: 'copies the saved run’s current setup into this routine. What it compares changes from the next run onward.',
  },
  syncing: {
    names: ['syncing…'],
    controls: ['automation-edit-sync'],
    title: 'Syncing',
    body: 'the copy is in flight. The routine’s next run will use the new setup.',
  },
  'keep-as-is': {
    names: ['keep as is'],
    title: 'Keep as is',
    body: 'leaves this routine on the setup it was built with, even though the saved run behind it has moved on.',
  },

  /* ── Schemas ────────────────────────────────────────────────────────────────── */
  'create-new-schema': {
    names: ['create new schema'],
    controls: ['create-schema-from-reconciliation'],
    title: 'Create New Schema',
    body: 'describes the shape of a source. A run can only compare fields that appear in one of these.',
  },
  'add-field-row': {
    names: ['add field row'],
    controls: ['schema-editor-add-row'],
    title: 'Add field row',
    body: 'one more field this source is expected to carry. Nothing is saved until you save the schema.',
  },
  'remove-field-row': {
    names: ['remove field row'],
    title: 'Remove field row',
    body: 'takes the field out of the shape. Runs that pair it will stop being able to compare it.',
  },
  'delete-schema': {
    names: ['delete schema'],
    controls: ['delete-schema'],
    title: 'Delete schema',
    body: 'removes it for the whole tenant. Any run pointing at it stops being able to compare.',
  },
  'download-schema-json': {
    names: ['download schema json'],
    controls: ['schema-editor-download'],
    title: 'Download schema JSON',
    body: 'the schema as stored, which is what to send someone when a source and a run disagree about a field.',
  },
  'retry-loading-schema': {
    names: ['retry loading schema'],
    title: 'Retry Loading Schema',
    body: 'asks the server again. It is a read — nothing you were editing is sent or lost.',
  },
  'add-a-config': {
    names: ['add a config'],
    controls: ['create-config-from-reconciliation'],
    title: 'Add a config',
    body: 'a connection for this side to pull from. A run cannot name a source it has no config for.',
  },

  /* ── Audits (DAR-UI-094) ────────────────────────────────────────────────────── */
  // D11 (OC53). Hands the rows no rule covers to the agent.
  'explain-to-the-agent': {
    names: ['explain to the agent'],
    title: 'Explain to the agent',
    body: 'opens the agent beside this check. Tell it what these rows are and it drafts the rule or cause, so the next run sorts them on its own.',
  },
  'retry-from-last-read': {
    names: ['retry from last read'],
    title: 'Retry from last read',
    body: 'runs this check again from what its last read already fetched, so no system is read twice. The rest of the audit stays as it is.',
  },
  'resolve-finding': {
    names: ['resolve finding'],
    controls: ['audit-verify-finding'],
    title: 'Resolve finding',
    body: 'checks this one record again now, in the background. If the systems agree it closes; if not it stays open, and the pill at the top says which.',
  },
  'export-finding': {
    names: ['export finding'],
    controls: ['audit-export-finding'],
    title: 'Export finding',
    body: 'downloads this finding as JSON with its records. For an order, every line comes with it and the stuck line in full.',
  },
  're-check-all-findings': {
    names: ['re-check all findings'],
    controls: ['audit-recheck-report', 'audit-recheck-statement'],
    title: 'Re-check all findings',
    body: 'checks every open finding under this statement again now, in the background. What was fixed since the morning closes; the rest stay open.',
  },
  /* DAR-UI-144 / DAR-UI-155: acknowledging a finding shows at once and saves behind. */
  acknowledge: {
    names: ['acknowledge'],
    controls: ['audit-ack-submit'],
    title: 'Acknowledge',
    body: 'marks this row as known and moves it out of Open now. With the reminder on, it comes back if it is still wrong after the remind days.',
  },
  'edit-acknowledgement': {
    names: ['edit acknowledgement'],
    title: 'Edit acknowledgement',
    body: 'changes the note or the reminder only. Who acknowledged it and when stay as they were.',
  },
  reopen: {
    names: ['reopen'],
    controls: ['audit-ack-reopen', 'run-record-ack-reopen'],
    title: 'Reopen',
    body: 'takes the acknowledgement off, so the row is back under Open now and its note goes with it.',
  },
  send: {
    names: ['send'],
    controls: ['audit-feedback-send'],
    title: 'Send',
    body: 'your note goes to the Darpan team with this finding attached. The answer comes by email, never into the app.',
  },
  feedback: {
    names: ['feedback'],
    title: 'Feedback',
    body: 'shows what your team told Darpan about this cause in the last two weeks, and takes one more note. Darpan replies by email.',
  },
  /* DAR-UI-156: the Starting page a run lands on. */
  retry: {
    names: ['retry'],
    controls: ['run-starting-retry'],
    title: 'Retry',
    body: 'sends the same run again with the same window and files. Nothing from the refused attempt is kept or counted.',
  },
  /* DAR-UI-153: the sync pair list's second group. */
  'start-allowance-only': {
    names: ['start allowance only'],
    controls: ['sync-allowance-toggle'],
    title: 'Start allowance only',
    body: 'opens the pairs that never pulse: their allowance only sets how long the daily check waits after its window ends.',
  },
  'export-findings': {
    names: ['export findings'],
    controls: ['audit-export-findings'],
    title: 'Export findings',
    body: 'downloads every finding under this statement for the period as JSON, with more ids and fields than the board shows.',
  },
  'export-report': {
    names: ['export report'],
    controls: ['audit-export-report'],
    title: 'Export report',
    body: 'downloads this day’s whole audit as JSON: every statement, check and finding. The page shows a slice of it.',
  },

  /* ── Insights (DAR-BE-334; were DAR-BE-164/167 scripts, DAR-UI-124's pages) ─────────── */
  'preview-send': {
    names: ['preview send'],
    controls: ['script-preview'],
    title: 'Preview send',
    body: 'runs the saved insight and schedule now and shows what it would send. No email or chat message goes out, and unsaved edits are left out.',
  },
  'send-now': {
    names: ['send now'],
    title: 'Send now',
    body: 'delivers this answer to its addresses and chat space once, now. Only the schedule’s owner can; the schedule is unchanged, and there is no unsend.',
  },
  'confirm-delete': {
    names: ['confirm delete'],
    controls: ['peak-delete-confirm', 'script-delete-confirm', 'sync-pair-delete-confirm'],
    title: 'Confirm delete',
    body: 'removes it for good. There is no undo and no copy kept.',
  },
  'new-query': {
    names: ['new insight'],
    title: 'New insight',
    body: 'a fresh insight on its own page, starting from a read of an audit’s findings. Nothing is kept until you press Save.',
  },
  run: {
    names: ['run'],
    controls: ['script-run'],
    title: 'Run',
    body: 'runs the read and script as written, unsaved edits included, on your data now, and adds the result under Runs. Nothing is saved or sent.',
  },
  running: {
    names: ['running…'],
    title: 'Running',
    body: 'it is already going. The page shows what came back when it finishes; pressing again does nothing.',
  },
  script: {
    names: ['script'],
    title: 'Script',
    body: 'shows the JEXL that turns what the read returned into a summary and files. The line a run failed on is marked.',
  },
  read: {
    names: ['read'],
    title: 'Read',
    body: 'shows the insight’s read as JSON: which source, which fields, and the filters and window. Its words are above the tabs.',
  },
  ask: {
    names: ['ask'],
    controls: ['script-ask-send'],
    title: 'Ask',
    body: 'hands your question to the agent. It writes an insight from what your audits keep, runs it, and puts it on this page for you to check and save.',
  },
  'ask-for-a-query': {
    names: ['ask for an insight'],
    title: 'Ask',
    body: 'say what you want to know about your data, in your own words. A field no audit keeps cannot be read, and the agent says so.',
  },
  'open-queries': {
    names: ['open insights'],
    title: 'Insights',
    body: 'this tenant’s insights: each reads what your audits keep and can send its answer by email or chat on a schedule.',
  },
  'on-schedule': {
    names: ['on schedule'],
    title: 'On schedule',
    body: 'whether the insight runs by itself at its time and sends. It is kept with Save; with no schedule set up it stays off.',
  },
  'on-schedule-set-up-a-schedule-first': {
    names: ['on schedule: set up a schedule first'],
    title: 'On schedule',
    body: 'there is no schedule yet to turn on. Open Schedule to set the time and where it sends, then turn it on.',
  },
  'put-back-my-version': {
    names: ['put back my version'],
    controls: ['script-ask-undo'],
    title: 'Put back my version',
    body: 'returns the read and script to what you had before the agent’s proposal. The agent’s run stays under Runs.',
  },
  'on-schedule-scheduling-needs-tenant-admin': {
    names: ['on schedule: scheduling needs tenant admin'],
    title: 'On schedule',
    body: 'a schedule sends the tenant’s data out, so only a tenant admin can turn one on or change it. You can still run and save the insight.',
  },
  'back-to-queries': {
    names: ['back to insights'],
    controls: ['script-back'],
    title: 'Back to Insights',
    body: 'the list of this tenant’s insights. Unsaved edits here are dropped on the way out.',
  },
  'delete-query': {
    names: ['delete insight'],
    controls: ['script-delete'],
    title: 'Delete insight',
    body: 'asks first. A deleted insight stops its schedule and leaves the Notifications grid; there is no undo.',
  },

  /* ── Peak periods (DAR-BE-328) ──────────────────────────────────────────────── */
  'open-peak-periods': {
    names: ['open peak periods'],
    controls: ['tenant-module-peak-periods'],
    title: 'Peak periods',
    body: 'this tenant’s busy windows, each with the runs it moves and the hours runs wait for.',
  },
  'set-up-peak-periods': {
    names: ['set up peak periods'],
    controls: ['tenant-module-peak-periods'],
    title: 'Set up peak periods',
    body: 'the list of busy windows, empty for now. Add one to move runs or keep them out of peak hours.',
  },
  'add-peak-period': {
    names: ['add peak period'],
    controls: ['peak-add'],
    title: 'Add peak period',
    body: 'a new period on its own page. No run changes until it has dates and is saved.',
  },
  'back-to-peak-periods': {
    names: ['back to peak periods'],
    controls: ['peak-back'],
    title: 'Back to peak periods',
    body: 'the list of this tenant’s peak periods. Unsaved edits here are dropped on the way out.',
  },
  'peak-period-on': {
    names: ['peak period on'],
    title: 'Peak period on',
    body: 'whether this period moves and holds runs at all. Off, every run keeps its normal time. Kept with Save.',
  },
  'save-peak-period': {
    names: ['save peak period'],
    title: 'Save peak period',
    body: 'keeps the name, dates, peak hours and on/off for the whole tenant. Scheduled runs follow it from then on.',
  },
  'delete-peak-period': {
    names: ['delete peak period'],
    controls: ['peak-delete'],
    title: 'Delete peak period',
    body: 'asks first. Its run times go with it and every run goes back to its normal time; there is no undo.',
  },
  'move-another-run': {
    names: ['move another run'],
    controls: ['peak-run-time-add'],
    title: 'Move another run',
    body: 'opens a new run time: one routine or audit starts at another time on one day of the peak, or every day.',
  },
  'save-run-time': {
    names: ['save run time'],
    title: 'Save run time',
    body: 'keeps this move now, without the page’s Save. A time inside peak hours still waits for them to end.',
  },
  'delete-run-time': {
    names: ['delete run time'],
    controls: ['peak-run-time-delete'],
    title: 'Delete run time',
    body: 'removes this move now, without the page’s Save. The run starts at its normal time on those days.',
  },
  'clear-peak-hours': {
    names: ['clear peak hours'],
    controls: ['peak-hours-clear'],
    title: 'Clear peak hours',
    body: 'empties both times. Saved like that, the period has no peak hours and no run waits for them.',
  },

  /* ── Sync pulse (DAR-BE-328) ────────────────────────────────────────────────── */
  'open-sync-pulse': {
    names: ['open sync pulse'],
    controls: ['pulses-settings', 'tenant-module-sync-pulse'],
    title: 'Sync pulse',
    body: 'this tenant’s sync pairs, each watching one daily check’s orders for ones that wait too long between systems.',
  },
  'set-up-sync-pulse': {
    names: ['set up sync pulse'],
    controls: ['tenant-module-sync-pulse'],
    title: 'Set up sync pulse',
    body: 'the list of sync pairs, empty for now. Add one to watch a daily check’s orders between its runs.',
  },
  'add-sync-pair': {
    names: ['add sync pair'],
    controls: ['sync-pair-add'],
    title: 'Add sync pair',
    body: 'a new pair on its own page. Nothing is watched until it has a run, an upstream side and is saved.',
  },
  'back-to-pulses': {
    names: ['back to pulses'],
    controls: ['sync-pair-back'],
    title: 'Back to Pulses',
    body: 'every pulse this tenant watches, each with its window, last pulse and anything past the allowance.',
  },
  'back-to-sync-pulse': {
    names: ['back to sync pulse'],
    controls: ['sync-pair-back'],
    title: 'Back to sync pulse',
    body: 'the list of this tenant’s sync pairs. Unsaved edits here are dropped on the way out.',
  },
  'sync-pulse-on': {
    names: ['sync pulse on'],
    title: 'Sync pulse on',
    body: 'whether this pair pulses at all. Off, nothing is read or posted. Kept with Save.',
  },
  'save-sync-pair': {
    names: ['save sync pair'],
    title: 'Save sync pair',
    body: 'keeps the pulse, the allowance and on/off for this pair. The next pulse follows them.',
  },
  'delete-sync-pair': {
    names: ['delete sync pair'],
    controls: ['sync-pair-delete'],
    title: 'Delete sync pair',
    body: 'asks first. Its pulses and the orders it was watching go with it; there is no undo.',
  },
  'hourly-summary': {
    names: ['hourly summary'],
    title: 'Hourly summary',
    body: 'whether the chat space gets a short card each hour with what is waiting. Kept with Save.',
  },

  /* ── Connections and settings ───────────────────────────────────────────────── */
  'run-connection-diagnostics': {
    names: ['run connection diagnostics'],
    title: 'Run connection diagnostics',
    body: 'makes one real call to the system and reports exactly what came back. It reads only and changes nothing.',
  },
  'close-diagnostics': {
    names: ['close diagnostics'],
    controls: ['connection-diagnostics-close'],
    title: 'Close diagnostics',
    body: 'dismisses the report. The connection is left exactly as the test found it.',
  },
  'keep-them': {
    names: ['keep them'],
    title: 'Keep them',
    body: 'saves nothing yet: the connection stays on its old address with its headers. Stored headers never follow a move, so the new address waits until you drop them.',
  },
  'delete-hotwax-source': {
    names: ['delete hotwax source'],
    title: 'Delete HotWax source',
    body: 'moves the connection to the bin and pauses its routines. Restore it from Show archived before the bin empties.',
  },
  'delete-netsuite-auth-profile': {
    names: ['delete netsuite auth profile'],
    title: 'Delete NetSuite auth profile',
    body: 'moves the profile to the bin, but only once nothing signs in with it. Anything still using it is named, and nothing is touched.',
  },
  'delete-sftp-server': {
    names: ['delete sftp server'],
    controls: ['delete-sftp-server'],
    title: 'Delete SFTP server',
    body: 'moves the server to the bin and pauses the routines that fetch through it. Refused while another tenant still uses it.',
  },
  'restore-connection': {
    names: ['restore connection'],
    controls: ['settings-restore-action'],
    title: 'Restore',
    body: 'brings the connection back from the bin with its kept data. Its routines stay paused until you resume them.',
  },
  'show-archived': {
    names: ['show archived'],
    title: 'Show archived',
    body: 'also lists the connections in the bin, each with Restore, until the bin empties.',
  },
  'delete-shopify-config': {
    names: ['delete shopify config'],
    title: 'Delete Shopify config',
    body: 'moves the connection to the bin and pauses its routines. Restore it from Show archived before the bin empties.',
  },
  'show-client-id': {
    names: ['show client id'],
    controls: ['toggle-client-id-visibility'],
    title: 'Show Client ID',
    body: 'reveals it on screen so it can be checked against NetSuite. It is not re-fetched and not changed.',
  },
  'hide-client-id': {
    names: ['hide client id'],
    controls: ['toggle-client-id-visibility'],
    title: 'Hide Client ID',
    body: 'masks it again. Nothing about the stored credential changes either way.',
  },
  'change-password': {
    names: ['change password'],
    controls: ['user-password-change'],
    title: 'Change password',
    body: 'sets a new one for this account. Other sessions stay signed in until they expire on their own.',
  },
  // DAR-UI-121: User Settings, profile first.
  'rename-display-name': {
    names: ['rename display name'],
    controls: ['user-rename'],
    title: 'Rename',
    body: 'puts the caret in your name. Enter or clicking away saves it, Esc keeps the old one; your username and sign-in stay as they are.',
  },
  'switch-tenant': {
    names: ['switch tenant'],
    controls: ['user-switch-tenant'],
    title: 'Switch',
    body: 'opens Ask Darpan already at /switch-tenant. A company picked there moves every open tab with it; no data in either company changes.',
  },
  'change-timezone': {
    names: ['change timezone'],
    controls: ['user-timezone-change'],
    title: 'Change',
    body: 'picks the zone times show in, for you alone. Cleared, it falls back to the tenant\u2019s zone, then this browser\u2019s; stored times never move.',
  },
  'change-notifications': {
    names: ['change notifications'],
    controls: ['user-notification-default-change'],
    title: 'Change',
    body: 'picks the chat space your own notifications go to. The tenant\u2019s spaces and everyone else\u2019s choice stay as they are.',
  },
  'manage-passkeys': {
    names: ['manage passkeys'],
    controls: ['passkeys-manage'],
    title: 'Manage',
    body: 'lists your passkeys to rename or remove. A name needs no proof; removing one asks for a current code or passkey first.',
  },
  // DAR-UI-120: the sign-in page's passkey links.
  'use-a-passkey-or-security-key': {
    names: ['use a passkey or security key'],
    controls: ['login-use-passkey'],
    title: 'Use a passkey or security key',
    body: 'opens the browser prompt for this username: this device, your phone or a key you plug in. Your password is not sent.',
  },
  'use-password-instead': {
    names: ['use password instead'],
    controls: ['login-use-password'],
    title: 'Use password instead',
    body: 'asks for your password this time. Your passkey stays registered, but this browser leads with the password until a passkey signs you in here again.',
  },
  // DAR-UI-132: the first card on a browser that kept an account, and the offer after a password sign-in.
  // The Welcome back row, named by what it does; the account it signs in as is its description.
  'sign-in-with-your-passkey': {
    names: ['sign in with your passkey'],
    controls: ['login-welcome-row'],
    title: 'Sign in',
    body: 'opens the passkey sheet for this account. If the passkey is not on this device any more, the password step follows.',
  },
  'sign-in-with-your-password': {
    names: ['sign in with your password'],
    controls: ['login-welcome-row'],
    title: 'Sign in',
    body: 'asks for this account\'s password. A passkey used here later, to sign in or approve the CLI, makes this browser lead with it.',
  },
  'another-account': {
    names: ['another account'],
    controls: ['login-another-account'],
    title: 'Another account',
    body: 'asks for a username instead. The account shown stays on this browser until someone else signs in here.',
  },
  'add-passkey': {
    names: ['add passkey'],
    title: 'Add passkey',
    body: 'saves a passkey on this device, so next time Touch ID or your screen lock signs you in with no password or code.',
  },
  'not-now': {
    names: ['not now'],
    controls: ['login-passkey-not-now'],
    title: 'Not now',
    body: 'skips this question for this sign-in only. Darpan asks again the next time you sign in.',
  },
  'forgot-password': {
    names: ['forgot password?'],
    controls: ['login-forgot-password'],
    title: 'Forgot password?',
    body: 'asks who you are, then emails a one-time code to the address on your account. With no email on file there is nowhere to send it.',
  },
  'send-a-new-code': {
    names: ['send a new code'],
    controls: ['login-reset-resend'],
    title: 'Send a new code',
    body: 'only the newest code works, so codes in older emails stop counting. Sends are capped each hour, so check spam before asking again.',
  },
  // DAR-UI-129: the recovery email's pencil and plus.
  'change-recovery-email': {
    names: ['change recovery email'],
    controls: ['recovery-email-change'],
    title: 'Change recovery email',
    body: 'replaces the address password reset codes go to. Until the new address saves, codes keep going to the old one.',
  },
  'add-recovery-email': {
    names: ['add recovery email'],
    controls: ['recovery-email-change'],
    title: 'Add recovery email',
    body: 'sets the address password reset codes go to. Nothing changes until it saves.',
  },
  'keep-a-version-now': {
    names: ['keep a version now'],
    controls: ['config-keep-version'],
    title: 'Keep a version now',
    body: 'saves this tenant’s whole audit setup as it stands, so a later edit can be rolled back to exactly this point.',
  },
  // DAR-UI-122: Tenant Settings rows. Pages say Open; popups say Add, Edit or Change.
  'open-notifications': {
    names: ['open notifications'],
    title: 'Notifications',
    body: 'opens every space and what posts to each: streaks, audit updates, routines, insights. A dot moved there takes effect on the click.',
  },
  'open-config-history': {
    names: ['open config history'],
    title: 'Config history',
    body: 'opens the kept versions of this tenant’s audit setup. Restoring one puts the live setup back to that point.',
  },
  'change-tenant-timezone': {
    names: ['change tenant timezone'],
    title: 'Change',
    body: 'how this tenant reads dates and times. Set it before the first automated run, or the team reads timestamps in the wrong zone.',
  },
  // DAR-UI-123: the Notifications page.
  'add-space': {
    names: ['add space'],
    controls: ['notifications-add-space'],
    title: 'Add space',
    body: 'a Slack channel or a Google Chat space, then which things move there. Nothing posts to it until something is moved.',
  },
  'reconnect-slack': {
    names: ['reconnect slack'],
    controls: ['notifications-slack-reconnect'],
    title: 'Reconnect',
    body: 'authorises Darpan in Slack again, as when it was first connected. Every Slack space keeps its channel.',
  },
  'replace-slack-token': {
    names: ['replace slack token'],
    controls: ['notifications-slack-token'],
    title: 'Replace token',
    body: 'swaps in a rotated xoxb- token. Slack checks it before it saves; every Slack space keeps its channel.',
  },
  'disconnect-slack': {
    names: ['disconnect slack'],
    controls: ['notifications-slack-disconnect'],
    title: 'Disconnect',
    body: 'drops the workspace now. Its spaces stay on the grid but post nothing until a workspace is connected again.',
  },
  'add-tenant': {
    names: ['+ add tenant'],
    controls: ['shared-with-add-chip'],
    title: 'Add tenant',
    body: 'shares this config with another tenant. They can run against it; they cannot edit or delete it.',
  },
  undo: {
    names: ['undo'],
    controls: ['shared-with-undo'],
    title: 'undo',
    body: 'puts a tenant back before you save. Once saved, sharing it again means adding it from scratch.',
  },

  /* ── Saving, and the toggles that change what runs next ─────────────────────── */
  save: {
    names: ['save'],
    controls: ['audit-ack-submit'],
    title: 'Save',
    body: 'writes this to the tenant now. Other tabs pick it up on their next load rather than immediately.',
  },
  'save-rule': {
    names: ['save rule'],
    title: 'Save rule',
    body: 'the pairing applies from the next run onward. It does not re-grade a run that has already finished.',
  },
  'save-filter': {
    names: ['save filter'],
    title: 'Save filter',
    body: 'the source changes what it fetches from the next run. Finished runs keep whatever they compared.',
  },
  'automation-is-running': {
    names: ['routine is running'],
    title: 'Routine is running',
    body: 'the schedule is live. Pausing it stops future runs only — everything it has already produced is kept.',
  },
  'automation-is-paused': {
    names: ['routine is paused'],
    title: 'Routine is paused',
    body: 'no run will fire. Starting it again picks up from the next scheduled time; the ones it missed are not made up.',
  },
  /* ── Icon actions that navigate, so they are links rather than buttons ──────── */
  'open-run': {
    names: ['open run'],
    controls: ['flowchart-run-button', 'run-history-open-workflow', 'run-result-open-workflow'],
    title: 'Open run',
    body: 'the run wizard for this saved run, prefilled from it. Nothing is compared until you finish it and start the run.',
  },
  'view-previous-runs': {
    names: ['view previous runs'],
    controls: ['ruleset-manager-view-history', 'run-result-view-history', 'view-all-run-results'],
    title: 'View previous runs',
    body: 'every execution of this saved run, newest first. Each one is a record of what was true when it went.',
  },
  'edit-automation': {
    names: ['edit routine'],
    controls: ['automation-edit-action'],
    title: 'Edit routine',
    body: 'changes its schedule, window and saved run. It takes effect from the next fire and leaves finished runs alone.',
  },
  'back-to-automations': {
    names: ['back to routines'],
    controls: ['back-automations'],
    title: 'Back to Routines',
    body: 'the list of every routine on this tenant. Nothing on this page is saved or discarded on the way.',
  },
  'open-full-config-dashboard': {
    names: ['open full config dashboard'],
    controls: ['ruleset-manager-auth-popup-dashboard'],
    title: 'Open full config dashboard',
    body: 'the connection behind this side, with its endpoints and credentials. Changing it affects every run that uses it.',
  },
  'edit-hotwax-auth': {
    names: ['edit hotwax auth'],
    title: 'Edit HotWax Auth',
    body: 'the credentials this connection uses. Every run and routine pointing at it picks the change up on its next run.',
  },
  'edit-shopify-config': {
    names: ['edit shopify config'],
    title: 'Edit Shopify Config',
    body: 'the credentials and shop this connection uses. Every run pointing at it picks the change up on its next run.',
  },
  'edit-netsuite-auth': {
    names: ['edit netsuite auth'],
    title: 'Edit NetSuite Auth',
    body: 'the credentials this auth profile signs in with. Every run pointing at it picks the change up on its next run.',
  },
  'back-to-netsuite-settings': {
    names: ['back to netsuite settings'],
    title: 'Back to NetSuite Settings',
    body: 'the NetSuite auth profiles and endpoints. Nothing on this page is saved on the way out.',
  },
  'back-to-hotwax-settings': {
    names: ['back to hotwax settings'],
    title: 'Back to HotWax Settings',
    body: 'the list of HotWax connections. Nothing on this page is saved on the way out.',
  },
  'back-to-shopify-settings': {
    names: ['back to shopify settings'],
    title: 'Back to Shopify Settings',
    body: 'the list of Shopify connections. Nothing on this page is saved on the way out.',
  },
  'back-to-tenant-settings': {
    names: ['back to tenant settings'],
    controls: ['notifications-back', 'peak-back', 'sync-pair-back'],
    title: 'Back to Tenant Settings',
    body: 'timezone, notifications and the schedule for this tenant. Nothing on this page is saved or discarded on the way.',
  },
  'back-to-run-editor': {
    names: ['back to run editor'],
    controls: ['back-run-editor'],
    title: 'Back to Run Editor',
    body: 'the list of saved runs on this tenant. Nothing here is saved on the way out, and the run it was showing is not discarded either.',
  },

  /* ── The shell, and controls that appear on many pages ──────────────────────── */
  cancel: {
    names: ['cancel'],
    title: 'Cancel',
    body: 'leaves without saving. Anything typed on this form is discarded, and nothing already saved is touched.',
  },
  back: {
    names: ['back'],
    title: 'Back',
    body: 'returns to the previous step. What you entered on this one is kept for when you come forward again.',
  },
  close: {
    names: ['close'],
    title: 'Close',
    body: 'dismisses this without keeping anything typed in it.',
  },
  next: {
    names: ['next', 'next records'],
    controls: ['diff-page-next'],
    title: 'Next',
    body: 'the next page of this list. It changes what you are looking at, never the records themselves.',
  },
  previous: {
    names: ['previous', 'previous records'],
    controls: ['diff-page-previous'],
    title: 'Previous',
    body: 'the page before this one. It changes what you are looking at, never the records themselves.',
  },
  'sign-in': {
    names: ['sign in'],
    title: 'Sign In',
    body: 'the tenant you were last using becomes active again — in every tab, because the active tenant is a server-side preference.',
  },
  'preview-in-darpan': {
    names: ['preview in darpan'],
    title: 'Preview in Darpan',
    body: 'shows what this surface will look like when it is built. Nothing here is live yet.',
  },
  'hide-preview': {
    names: ['hide preview'],
    title: 'Hide Preview',
    body: 'folds the preview away. It was never live, so nothing is lost.',
  },

  /* ── CLI sign-in (DAR-UI-103) ───────────────────────────────────────────────── */
  'continue-with-this-code': {
    names: ['continue with this code'],
    title: 'Continue',
    body: 'looks the code up and shows which computer asked, before anything is approved. An expired or mistyped code is simply not found.',
  },
  'approve-cli-sign-in': {
    names: ['approve cli sign-in'],
    title: 'Approve',
    body: 'lets that terminal act as you, with your permissions in each tenant, for 7 or 30 days by your role there. Only for a code you just started.',
  },
  'deny-cli-sign-in': {
    names: ['deny cli sign-in'],
    controls: ['cli-login-deny'],
    title: 'Deny',
    body: 'refuses this one request; that terminal gets nothing and has to run darpan login again. CLIs you already approved keep working.',
  },

  /* ── Two-factor (DAR-BE-264) and passkeys (DAR-BE-270) ─────────────────────── */
  'use-a-passkey': {
    names: ['use a passkey'],
    controls: ['cli-login-use-passkey', 'login-two-factor-use-passkey', 'two-factor-proof-use-passkey'],
    title: 'Use a passkey',
    body: 'answers with your fingerprint, face, phone or security key instead of six digits. Closing the browser prompt changes nothing; try again or go back to the code.',
  },
  'add-a-passkey': {
    names: ['add a passkey'],
    controls: ['passkey-add'],
    title: 'Add a passkey',
    body: 'registers this device or a security key. A first passkey turns two-factor on and ends your other sessions and CLI sign-ins.',
  },
  'use-a-recovery-code': {
    names: ['use a recovery code'],
    controls: ['login-two-factor-use-recovery'],
    title: 'Use a recovery code',
    body: 'signs in with one of the codes you saved. That code stops working the moment it is used, so make new ones when few are left.',
  },
  'use-the-app-code': {
    names: ['use the app code'],
    controls: ['cli-login-use-app', 'login-two-factor-use-app', 'two-factor-proof-use-app'],
    title: 'Use the app code',
    body: 'answers with the six digits from your authenticator app instead. Switching uses nothing up; your passkeys stay registered.',
  },
  copy: {
    names: ['copy'],
    controls: ['two-factor-codes-copy', 'two-factor-key-copy', 'api-key-copy'],
    title: 'Copy',
    body: 'puts it on your clipboard. Darpan never shows it again, so paste it somewhere safe now.',
  },
  // DAR-DOCS-010: Tenant Settings' API keys.
  'add-api-key': {
    names: ['add api key'],
    controls: ['api-key-add'],
    title: 'Add API key',
    body: 'mints a key for one integration and shows it once. It reads this tenant only, and stops on its expiry date unless rotated.',
  },
  'rotate-api-key': {
    names: ['rotate api key'],
    controls: ['api-key-rotate'],
    title: 'Rotate API key',
    body: 'gives the integration a new key, shown once. The old one keeps working for an hour, long enough to swap it in.',
  },
  'disable-api-key': {
    names: ['disable api key'],
    controls: ['api-key-disable'],
    title: 'Disable API key',
    body: 'turns the key off now: its next request is refused. Not undone; add a new key to let the integration back in.',
  },
  download: {
    names: ['download'],
    controls: ['two-factor-codes-download'],
    title: 'Download',
    body: 'saves the recovery codes as a text file. Each code signs in as you once, so keep the file like a password.',
  },
  'set-up': {
    names: ['set up'],
    controls: ['two-factor-setup'],
    title: 'Set up',
    body: 'turns on codes from an authenticator app. Your other sessions and CLI sign-ins end once its first code is confirmed.',
  },
  'new-app': {
    names: ['new app'],
    controls: ['two-factor-replace'],
    title: 'New app',
    body: 'moves two-factor to another phone or app. The old app\u2019s codes stop working the moment the new one is confirmed.',
  },
  'turn-off': {
    names: ['turn off'],
    controls: ['two-factor-off'],
    title: 'Turn off',
    body: 'removes the authenticator app. With a passkey left nothing else changes; with none, two-factor goes off and your other sessions and CLI sign-ins end.',
  },
  'new-codes': {
    names: ['new codes'],
    controls: ['two-factor-new-codes'],
    title: 'New codes',
    body: 'makes ten fresh recovery codes. Every code from the old set stops working at once.',
  },

  /* ── Wrapper buttons the sweep could not see until DAR-UI-103 ───────────────── */
  'save-refined-fields': {
    names: ['save refined fields'],
    title: 'Save refined fields',
    body: 'replaces this schema’s field list for the whole tenant. Source files are checked against it from the next run; finished runs are not re-checked.',
  },
  'after-each-run': {
    names: ['after each run'],
    title: 'After each run',
    body: 'whether the email to everyone with access, plus the extra addresses, and the chat space’s card go out when each audit run finishes. It takes effect on save.',
  },
  'save-query': {
    names: ['save insight'],
    title: 'Save insight',
    body: 'checks the read and script and keeps them, with the schedule, for the whole tenant. The schedule runs the saved version; an unsaved edit never runs on schedule.',
  },

  /* ── The agent, on an audit and on a run's results (DAR-UI-104/105, DAR-UI-176) ─────────────────────────────────────── */
  agent: {
    names: ['agent'],
    controls: ['audit-agent-toggle', 'audit-tab-agent', 'run-agent-toggle', 'run-tab-agent'],
    title: 'Agent',
    body: 'opens the conversation about what is picked: the finding or record, else the audit or run. Changes it drafts wait as cards until someone with edit access approves them.',
  },
  'send-to-agent': {
    names: ['send to agent'],
    controls: ['agent-submit'],
    title: 'Send to agent',
    body: 'your words go to the agent with the finding or record open here. Keys, emails and phones are masked first; a message alone never changes anything.',
  },
  'approve-change': {
    names: ['approve change'],
    controls: ['proposal-approve'],
    title: 'Approve change',
    body: 'applies exactly the plan on this card. If the audit moved since it was planned, nothing is written and the card shows the new plan instead.',
  },
  'reject-change': {
    names: ['reject change'],
    controls: ['proposal-reject'],
    title: 'Reject change',
    body: 'closes this draft for good; it can never be applied. The audit is untouched, and the agent can still draft a different one.',
  },
  'revert-change': {
    names: ['revert change'],
    controls: ['proposal-revert'],
    title: 'Revert change',
    body: 'drafts the undo of this applied change as a new card. Nothing goes back until someone approves that card.',
  },
})

/**
 * Controls whose name the product builds out of live data — a file name, a chip value, a
 * rule number. No fixed key can match, and the varying half is always the tenant's own
 * record rather than vocabulary, so the answer deliberately ignores it.
 *
 * Kept short on purpose: a pattern that fires on something it did not mean is the
 * confident wrong answer the exact registry exists to avoid.
 */
export const ACTION_PATTERNS: readonly (readonly [RegExp, ActionEntry])[] = Object.freeze([
  // "Revoke <host>": the CLI session list names each button by the computer it signed in from.
  // "Request access in <tenant>": the tenant is data, the request is the same everywhere.
  // The tenant is optional for the same reason as retry's count: the coverage sweep reads the template with the hole removed.
  [/^request access in( .+)?$/, {
    title: 'Request access',
    body: 'asks a Darpan admin to turn the CLI on for you in this tenant, with your reason attached. Nothing changes until one of them approves it.',
  }],
  // DAR-UI-140: Audit settings priority cells, named "<statement code> priority: <level>" and "<reason> priority: <level or Same as code>".
  [/^r\d+ priority: .+$/, {
    title: 'Statement priority',
    body: 'decides where this statement\u2019s findings sit on the board\u2019s Priority view; P0 and P1 open on their own hints. Its reasons follow unless they set their own.',
  }],
  [/^.+ priority: .+$/, {
    title: 'Reason priority',
    body: 'this reason\u2019s own level overrides the statement\u2019s for findings with this cause. Same as puts it back to following the statement.',
  }],
  [/^revoke .+$/, {
    title: 'Revoke',
    body: 'signs that computer’s CLI out now. Its next command is refused until someone runs darpan login there and approves a new code.',
  }],
  [/^download .+$/, {
    title: 'Download',
    body: 'the source file as the run received it. Useful for checking a record by hand that the run reported as missing.',
  }],
  // "Remove passkey <name>": before the general remove, which describes an unsaved form.
  [/^remove passkey( .+)?$/, {
    title: 'Remove passkey',
    body: 'ends it now; it stops signing you in. Your last way in stays while your role requires two-factor.',
  }],
  [/^remove .+$/, {
    title: 'Remove',
    body: 'takes this one off the list. Nothing changes for anybody else until the form is saved.',
  }],
  [/^move .+ (up|down)$/, {
    title: 'Move stage',
    body: 'changes the order records should reach the stages in. Saving rebuilds the checks; past runs keep the order they ran with.',
  }],
  [/^change (rule|exception) .+$/, {
    title: 'Change',
    body: 'opens this line where it stands, as the field and value it says. Nothing is saved until Save.',
  }],
  [/^.+ is a finding$/, {
    title: 'Finding',
    body: 'says whether this place\u2019s records count toward Findings. A place that is not a finding still shows its records, quietly.',
  }],
  [/^check statement .+$/, {
    title: 'Statement',
    body: 'off leaves the statement out of the audit from its next run. Its findings so far stay on record.',
  }],
  [/^open rules for .+$/, {
    title: 'Open rules',
    body: 'goes to the run this check reads. A rule changed there changes this check from its next run, and every other check on that run.',
  }],
  [/^stop showing .+$/, {
    title: 'Stop showing',
    body: 'takes this field off what each record shows. Records from runs already made keep it.',
  }],
  // "Edit chat space <name>": each Notifications column names its space (DAR-UI-123).
  [/^edit chat space( .+)?$/, {
    title: 'Edit',
    body: 'renames this space, replaces its webhook, switches it off, or deletes it once nothing uses it. Messages already sent stay.',
  }],
  // "Send test to <space>" and "Post <thing> in <space>" / "Post <thing> nowhere": the Notifications grid (DAR-UI-123).
  [/^send test to( .+)?$/, {
    title: 'Send test',
    body: 'posts one short line to this space now, to show it arrives. It carries nothing from your runs.',
  }],
  [/^post .+ (in .+|nowhere)$/, {
    title: 'Where it posts',
    body: 'moves this one thing there, from its next post. Each row posts to one place, so its old dot clears; other rows stay.',
  }],
  [/^edit rule .+$/, {
    title: 'Edit rule',
    body: 'opens this pairing’s operator, sequence and pre-actions. It applies from the next run, never to a finished one.',
  }],
  [/^notifying — .+$/, {
    title: 'Notifying',
    body: 'this run will message that chat space when it finishes. Pressing it again stops the message, not the run.',
  }],
  // The count is live ("Retry 3 not run"); the template sweep reads it with the count gone.
  [/^retry (\d+ )?not run$/, {
    title: 'Retry not run',
    body: 'goes again for each check that did not run, one after another, from what its last read already fetched. Checks that ran are left alone.',
  }],
  // DAR-UI-124, DAR-BE-334: each Queries row named its query ("Open query <name>"); the insight page's facts name their value.
  // DAR-UI-184: the regex is this entry's seed key, so it keeps the old word; only the text says insight.
  [/^open query .+$/, {
    title: 'Open',
    body: 'this insight’s own page: what it reads, its script, its schedule and its runs.',
  }],
  [/^schedule: .+$/, {
    title: 'Schedule',
    body: 'sets the time it runs each day, in the tenant’s zone, and where it sends. Only a tenant admin can change it. Kept with Save.',
  }],
  [/^sends to: .+$/, {
    title: 'Sends to',
    body: 'picks the email addresses and chat space its answer goes to, with the time it runs. Kept with Save.',
  }],
  // DAR-BE-328: each Peak periods row names its period ("Open peak period <name>").
  [/^open peak period .+$/, {
    title: 'Open',
    body: 'this period’s own page: its dates, peak hours, the runs it moves and the runs that wait.',
  }],
  // DAR-BE-328: each Sync pulse row names its pair ("Open sync pair <label>"); the pair page's facts name their value.
  [/^open sync pair .+$/, {
    title: 'Open',
    body: 'this pair’s own page: its pulse, its allowance, today’s charts and the orders past the allowance.',
  }],
  [/^every: .+$/, {
    title: 'Every',
    body: 'sets how often the pulse reads both systems: every 1 to 6 hours, or off. Kept with Save.',
  }],
  [/^allowance: .+$/, {
    title: 'Allowance',
    body: 'sets how long an order may wait before it counts as late, 15 minutes to 48 hours. Kept with Save.',
  }],
  [/^run: .+$/, {
    title: 'Run',
    body: 'picks the daily check this pair watches. Its two systems become the pair’s two sides.',
  }],
  [/^upstream side: .+$/, {
    title: 'Upstream side',
    body: 'picks the system orders reach first. The pulse reads it for orders the other side does not have yet.',
  }],
  [/^chat space: .+$/, {
    title: 'Chat space',
    body: 'picks where late orders and the hourly summary are posted, or none.',
  }],
  // DAR-BE-451. The automation page's run email cell, named by what it holds ("Run email: Off").
  [/^run email: .+$/, {
    title: 'Run email',
    body: 'who gets each finished run by email, in the same words as its chat card. A run played by hand emails nobody.',
  }],
  [/^hourly summary: .+$/, {
    title: 'Hourly summary',
    body: 'turns a short card each hour in the chat space on or off. Kept with Save.',
  }],
  [/^export .+ extract$/, {
    title: 'Export extract',
    body: 'downloads exactly what that system’s read returned for this check that morning: the raw records, before any comparison.',
  }],
  [/^(expand|collapse) .+ (object|array)$/, {
    title: 'Expand',
    body: 'opens this branch of the record. It is the value the run actually compared, not a re-formatting of it.',
  }],
  // DAR-UI-127: Audit settings names each statement row "Open statement <code>" and its facts "<fact>: <value>".
  [/^open statement .+$/, {
    title: 'Statement',
    body: 'opens its words and the checks that test it. A change saves from there and counts from the next run.',
  }],
  [/^audit schedule: .+$/, {
    title: 'Schedule',
    body: 'sets when every check of this audit starts each day, and in which zone. The switch by the name pauses them all.',
  }],
  [/^after each run: .+$/, {
    title: 'After each run',
    body: 'turns the email after each run on or off and adds addresses beyond the members. Only tenant admins can change it.',
  }],
  [/^audit posts to: .+$/, {
    title: 'Posts to',
    body: 'picks the chat space that gets a summary card after each run, or None. The same choice as this audit’s row in Notifications.',
  }],
  // DAR-UI-128: each Ruleset manager conclusion row is named "Open conclusion <name>".
  // DAR-UI-135: each condition reads as a sentence and is named "Change this line: <sentence>".
  [/^change this line: .+$/, {
    title: 'Change this line',
    body: 'turns this one condition into a row: what is checked, the test, the values. Nothing is saved until Save conclusions.',
  }],
  [/^open conclusion .+$/, {
    title: 'Conclusion',
    body: 'opens it in place: its name, what it explains, its lines, its question, how it shows and your fix. Nothing is saved until Save conclusions.',
  }],
  // DAR-UI-135: each part of an open conclusion reads plain and is named "Change <part>: <what it says>".
  [/^change name: .+$/, {
    title: 'Name',
    body: 'picks this conclusion’s name from your list, or the plus makes a new one. Several runs can share a name, so it is picked, not retyped.',
  }],
  [/^change what it explains: .+$/, {
    title: 'Explains',
    body: 'the failed check this conclusion is tried on. It never names a row that failed some other check.',
  }],
  [/^change the question: .+$/, {
    title: 'Asks',
    body: 'the one question this conclusion answers, shown with each finding it names. Nothing is saved until Save conclusions.',
  }],
  [/^change how it shows: .+$/, {
    title: 'Shows as',
    body: 'what a row it names becomes: Shown stays a finding, Expected counts as expected, Hidden is left out of counts. Applies from the next run.',
  }],
  [/^change the fix: .+$/, {
    title: 'Fix',
    body: 'your own words on how to put it right; Darpan never writes them. Every finding this conclusion names carries them.',
  }],
  // DAR-UI-125: each earlier row on Config history is named "Restore version <n>".
  [/^restore version .+$/, {
    title: 'Restore',
    body: 'shows what putting this version back would change, before anything does. Your config now is kept as a version first.',
  }],
] as const)

/** A bundled regex action's seed key: what an admin's edit of it is stored under. */
export function actionPatternKey(re: RegExp): string {
  return `pattern:${re.source}`
}

/** Name to id, and test id to the ids that claim it. */
const BY_NAME = new Map<string, string>()
const BY_CONTROL = new Map<string, string[]>()
for (const [id, entry] of Object.entries(MASCOT_ACTIONS)) {
  for (const name of entry.names) if (!BY_NAME.has(name)) BY_NAME.set(name, id)
  for (const control of entry.controls ?? []) BY_CONTROL.set(control, [...(BY_CONTROL.get(control) ?? []), id])
}

/**
 * The bundled entry that answers a control, with the key its edits are stored under: the entry its test id names (one
 * claimant, or the claimant whose names hold the name it reads now), then an id, then a name, then a pattern. `name` may be
 * a term the recogniser already resolved (an id).
 */
function bundledMatch(name: string | null | undefined, testId?: string | null): { key: string; entry: ActionEntry } | null {
  const claimants = testId ? BY_CONTROL.get(testId) : undefined
  if (claimants) {
    const id = claimants.length === 1 ? claimants[0] : claimants.find((candidate) => name && MASCOT_ACTIONS[candidate]!.names.includes(name))
    if (id) return { key: id, entry: MASCOT_ACTIONS[id]! }
  }
  if (!name) return null
  const id = Object.prototype.hasOwnProperty.call(MASCOT_ACTIONS, name) ? name : BY_NAME.get(name)
  if (id) return { key: id, entry: MASCOT_ACTIONS[id]! }
  for (const [pattern, entry] of ACTION_PATTERNS) if (pattern.test(name)) return { key: actionPatternKey(pattern), entry }
  return null
}

/** The id of the named entry a control resolves to in the bundle (by test id, else name), or null: the recogniser's term. */
export function bundledActionId(name: string | null | undefined, testId?: string | null): string | null {
  const key = bundledMatch(name, testId)?.key
  return key && Object.prototype.hasOwnProperty.call(MASCOT_ACTIONS, key) ? key : null
}

/** The registries only: no data, no edits. What the bundle itself answers, which is what a data entry may never shadow. */
export function lookupBundledAction(name: string | null | undefined): ActionEntry | null {
  return bundledMatch(name)?.entry ?? null
}

/**
 * A bundled id or name, then the bundled patterns, then data names, then data wildcards (DAR-BE-313), so data can
 * only answer a control the bundle does not. An admin's edit replaces the words of the bundled entry that answered;
 * hiding it makes the control unknown (silent, not stumped).
 */
export function lookupAction(name: string | null | undefined): ActionEntry | null {
  const match = bundledMatch(name)
  if (!match) return name ? dataAction(name) : null
  const edit = editFor('MASCOT_ACTION', match.key)
  if (!edit) return match.entry
  if (edit.hidden) return null
  return { title: edit.title ?? match.entry.title, body: edit.body ?? match.entry.body }
}

/** True when an admin hid the bundled control entry that answers this name: a hidden control is silent, not "stumped". */
export function isHiddenAction(name: string | null | undefined): boolean {
  const match = bundledMatch(name)
  return match !== null && editFor('MASCOT_ACTION', match.key)?.hidden === true
}

