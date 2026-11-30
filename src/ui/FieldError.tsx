import { Disclosure } from './motion';
import { errorTextClass } from './ui-classes';

/** A field's error under its input (K): it expands in, never shakes; the input's border turns to warning. */
export function FieldError({ id, text }: { id: string; text: string | undefined }) {
  return (
    <Disclosure open={text !== undefined}>
      {text !== undefined && (
        <p id={id} className={errorTextClass}>
          {text}
        </p>
      )}
    </Disclosure>
  );
}
