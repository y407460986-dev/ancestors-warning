import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { removePerson, updatePerson } from '../core/graph';
import type { Condition, Family } from '../core/graph';
import type { NewCondition } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import type { ApplyChange } from './changes';
import { conditionChange } from './condition-form';
import type { ConditionChanges } from './condition-form';
import { ConditionForm } from './ConditionForm';
import { ConnectForm } from './ConnectForm';
import { EditPersonForm } from './EditPersonForm';
import { IllnessSummary } from './IllnessSummary';
import { linkedNames, yearsText } from './family-view';
import type { PersonRow } from './family-view';
import type { ElderAction } from './flow';
import { Portrait } from './haunt';
import { Chevron, Disclosure, scrollBehavior, transitionName } from './motion';
import type { FreshKind } from './motion';
import { alertClass, secondaryButton } from './ui-classes';

type Mode = { kind: 'view' } | { kind: 'edit-person' } | { kind: 'add-condition' } | { kind: 'edit-condition'; id: string } | { kind: 'connect' };

interface PersonCardProps {
  family: Family;
  row: PersonRow;
  /** Step 10 U1: set when the latest commit added or changed this person; the card plays it once, on mount. */
  fresh?: FreshKind;
  /** G1: every change is handed over as an operation on the latest family. */
  onApply: ApplyChange;
  /** S5: this person is not connected to me yet. */
  unconnected: boolean;
  /** S3, S4: another view asked for one of this card's forms. */
  request?: { action: ElderAction; nonce: number } | null;
}

const smallButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-rule bg-page px-3 py-2 text-sm text-ink hover:border-ink';

function sameMode(a: Mode, b: Mode): boolean {
  return a.kind === b.kind && (a.kind !== 'edit-condition' || (b.kind === 'edit-condition' && a.id === b.id));
}

/**
 * One person in the people list (Step 12 S2): the name, who they are, the years and the illnesses; "Edit details" and
 * "Add an illness"; "Edit" on each illness. Delete and Remove are at the end of their edit forms and happen at once,
 * with Undo (B2). Every open is a new form (G2).
 */
export function PersonCard({ family, row, fresh, onApply, unconnected, request }: PersonCardProps) {
  const { person, label } = row;
  const [mode, setMode] = useState<Mode>({ kind: 'view' });
  const [formKey, setFormKey] = useState(0);
  const [focusOnOpen, setFocusOnOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const idPrefix = `person-${person.id.replace(/[^\w-]/g, '_')}`;
  const isMe = family.meId === person.id;
  const card = useRef<HTMLLIElement>(null);
  // The control that opened a panel stays in place (D); focus returns to it when the panel closes.
  const editButton = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const connectButton = useRef<HTMLButtonElement>(null);
  const conditionButtons = useRef(new Map<string, HTMLButtonElement>());

  function opener(current: Mode): HTMLButtonElement | null | undefined {
    if (current.kind === 'edit-person') return editButton.current;
    if (current.kind === 'add-condition') return addButton.current;
    if (current.kind === 'connect') return connectButton.current;
    if (current.kind === 'edit-condition') return conditionButtons.current.get(current.id);
    return null;
  }

  function open(next: Mode, focus = false) {
    setProblem(null);
    setFocusOnOpen(focus);
    setFormKey((key) => key + 1);
    setMode(next);
  }

  function close() {
    opener(mode)?.focus({ preventScroll: true });
    setMode({ kind: 'view' });
  }

  /** Opens `next`, or closes it when it is already open (the control is the panel's header). */
  function toggle(next: Mode) {
    if (sameMode(mode, next)) close();
    else open(next);
  }

  // S3, S4: the tree's "Edit …" and an elder question's "Write down the answer" open a form here, in view, focused.
  const handled = useRef(0);
  useEffect(() => {
    if (request === null || request === undefined || request.nonce === handled.current) return;
    handled.current = request.nonce;
    const { action } = request;
    if (action.panel === 'add-parent') return;
    const conditionKnown = action.panel === 'edit-condition' && person.conditions.some((c) => c.id === action.conditionId);
    open(
      action.panel === 'edit-condition'
        ? conditionKnown
          ? { kind: 'edit-condition', id: action.conditionId }
          : { kind: 'edit-person' }
        : action.panel === 'add-condition'
          ? { kind: 'add-condition' }
          : { kind: 'edit-person' },
      true,
    );
    requestAnimationFrame(() => card.current?.scrollIntoView({ block: 'start', behavior: scrollBehavior() }));
    // Runs once per request (a new request is a new nonce).
  }, [request]);

  /** B2: at once, with Undo; the message names the links that went with the person. */
  function deleteNow() {
    const links = linkedNames(family, person.id);
    const text = links.length > 0 ? copy.people.deletedLinks(person.name, links) : copy.people.deleted(person.name);
    const error = onApply((latest) => ({ ok: true, value: removePerson(latest, person.id) }), text);
    if (error !== null) setProblem(copy.errorFor(error.code));
  }

  /**
   * G1: run on the latest record, not the one shown when the form opened. Step 12b R1: a recorded illness gets only
   * the fields the person changed in the form; an illness that is gone is not added again.
   */
  function saveCondition(condition: NewCondition, existing: Condition | null, changes: ConditionChanges | null): boolean {
    const id = existing?.id ?? crypto.randomUUID();
    const error = onApply(conditionChange(person.id, id, condition, existing === null ? null : (changes ?? {})), copy.people.saved(person.name));
    if (error !== null) {
      setProblem(copy.errorFor(error.code));
      return false;
    }
    close();
    return true;
  }

  /** B2: at once, with Undo. */
  function removeCondition(conditionId: string) {
    const error = onApply((latest) => {
      const current = Object.hasOwn(latest.people, person.id) ? latest.people[person.id] : undefined;
      return updatePerson(latest, person.id, { conditions: (current?.conditions ?? []).filter((c) => c.id !== conditionId) });
    }, copy.people.saved(person.name));
    if (error !== null) setProblem(copy.errorFor(error.code));
  }

  const cardClass =
    'person-card scroll-mt-4 rounded-lg border bg-card p-4 ' +
    (person.placeholder === true ? 'border-dashed border-rule ' : 'border-rule ') +
    (person.living ? '' : 'border-l-4 border-l-ghost');
  const editOpen = mode.kind === 'edit-person';
  const addOpen = mode.kind === 'add-condition';
  const connectOpen = mode.kind === 'connect';
  const reminder = person.living && !isMe;

  return (
    <li ref={card} className={cardClass} data-fresh={fresh} style={{ '--vt-name': transitionName('person', person.id) } as CSSProperties}>
      {/* Step 11: the person's portrait beside the name. In the list no face watches (design.md H7). */}
      <div className="flex items-start gap-3">
        <Portrait person={person} watching={false} size="list" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="font-display text-xl">{person.name}</h3>
            <p className="text-ink-soft">{label}</p>
          </div>
          <p className="mt-1 text-sm text-ink-soft">{yearsText(person)}</p>
          {person.birthplace !== undefined && <p className="text-sm text-ink-soft">{person.birthplace}</p>}
          {person.placeholder === true && <p className="mt-2 text-sm italic text-ink-soft">{copy.people.placeholderNote}</p>}
          {unconnected && <p className="mt-2 text-sm text-ink-soft">{copy.notConnected}</p>}
        </div>
      </div>

      <Disclosure open={problem !== null}>
        {problem !== null && (
          <p role="alert" className={`mt-3 ${alertClass}`}>
            {problem}
          </p>
        )}
      </Disclosure>

      <section className="mt-4 border-t border-rule pt-3" aria-label={`${copy.conditions.heading}: ${person.name}`}>
        <h4 className="text-base font-semibold">{copy.conditions.heading}</h4>
        {person.conditions.length === 0 ? (
          <p className="mt-1 text-sm text-ink-soft">{copy.conditions.none}</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {person.conditions.map((condition) => {
              const editing = mode.kind === 'edit-condition' && mode.id === condition.id;
              const panelId = `${idPrefix}-condition-${condition.id.replace(/[^\w-]/g, '_')}`;
              return (
                <li key={condition.id}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="min-w-0 flex-1">
                      <IllnessSummary condition={condition} />
                    </p>
                    <button
                      ref={(element) => {
                        if (element === null) conditionButtons.current.delete(condition.id);
                        else conditionButtons.current.set(condition.id, element);
                      }}
                      type="button"
                      className={smallButton}
                      aria-label={copy.conditions.editLabel(condition.originalText)}
                      aria-expanded={editing}
                      aria-controls={`${panelId}-panel`}
                      onClick={() => toggle({ kind: 'edit-condition', id: condition.id })}
                    >
                      {copy.conditions.edit}
                      <Chevron />
                    </button>
                  </div>
                  <Disclosure open={editing} id={`${panelId}-panel`} onEscape={close}>
                    {editing && (
                      <ConditionForm
                        key={formKey}
                        idPrefix={panelId}
                        heading={copy.conditions.editHeading}
                        initial={condition}
                        living={person.living}
                        reminder={reminder}
                        focusOnOpen={focusOnOpen}
                        onSave={(saved, changes) => saveCondition(saved, condition, changes)}
                        onCancel={close}
                        onRemove={() => removeCondition(condition.id)}
                        removeLabel={copy.conditions.removeLabel(condition.originalText)}
                      />
                    )}
                  </Disclosure>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="mt-3 flex flex-wrap gap-3">
        <button
          ref={editButton}
          type="button"
          className={secondaryButton}
          aria-label={copy.people.editLabel(person.name)}
          aria-expanded={editOpen}
          aria-controls={`${idPrefix}-edit-panel`}
          onClick={() => toggle({ kind: 'edit-person' })}
        >
          {copy.people.edit}
          <Chevron />
        </button>
        <button
          ref={addButton}
          type="button"
          className={secondaryButton}
          aria-label={copy.conditions.addLabel(person.name)}
          aria-expanded={addOpen}
          aria-controls={`${idPrefix}-new-condition-panel`}
          onClick={() => toggle({ kind: 'add-condition' })}
        >
          {copy.conditions.add}
          <Chevron />
        </button>
        {unconnected && (
          <button
            ref={connectButton}
            type="button"
            className={secondaryButton}
            aria-expanded={connectOpen}
            aria-controls={`${idPrefix}-connect-panel`}
            onClick={() => toggle({ kind: 'connect' })}
          >
            {copy.people.connect}
            <Chevron />
          </button>
        )}
      </div>
      <Disclosure open={editOpen} id={`${idPrefix}-edit-panel`} onEscape={close}>
        {editOpen && (
          <EditPersonForm
            key={formKey}
            idPrefix={`${idPrefix}-edit`}
            person={person}
            isMe={isMe}
            onApply={onApply}
            onDone={close}
            onDelete={deleteNow}
            focusOnOpen={focusOnOpen}
          />
        )}
      </Disclosure>
      <Disclosure open={addOpen} id={`${idPrefix}-new-condition-panel`} onEscape={close}>
        {addOpen && (
          <ConditionForm
            key={formKey}
            idPrefix={`${idPrefix}-new-condition`}
            heading={copy.conditions.addHeading(person.name)}
            initial={null}
            living={person.living}
            reminder={reminder}
                        focusOnOpen={focusOnOpen}
            onSave={(saved) => saveCondition(saved, null, null)}
            onCancel={close}
          />
        )}
      </Disclosure>
      <Disclosure open={connectOpen} id={`${idPrefix}-connect-panel`} onEscape={close}>
        {connectOpen && <ConnectForm key={formKey} idPrefix={`${idPrefix}-connect`} family={family} person={person} onApply={onApply} onDone={close} />}
      </Disclosure>
    </li>
  );
}
