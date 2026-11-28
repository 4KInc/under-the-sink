import { isUncertain, KIND_WORDS, kindsOf, type LabelRecord } from "@sink/core";

/** What the label says about hazards, in words (never colour alone). */
export function Badges({ r }: { r: LabelRecord }) {
  if (isUncertain(r))
    return (
      <p class="badges">
        <span class="badge badge-unknown">Can't confirm what's in it</span>
      </p>
    );
  const signal = r.signalWord;
  const kinds = [...kindsOf(r)].filter((k) => k !== "unknown").map((k) => KIND_WORDS[k]);
  const strong = signal.value === "DANGER" || signal.value === "WARNING";
  return (
    <p class="badges">
      {signal.value ? (
        <span class={strong ? "badge badge-signal" : "badge"}>
          {signal.printed && signal.printed.toUpperCase() !== signal.value
            ? `${signal.printed} (${signal.value.toLowerCase()})`
            : signal.value.charAt(0) + signal.value.slice(1).toLowerCase()}
        </span>
      ) : null}
      {kinds.map((k) => (
        <span key={k} class="badge">
          {k}
        </span>
      ))}
    </p>
  );
}
