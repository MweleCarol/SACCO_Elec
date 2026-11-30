"use client";

import { useId, useRef, useState } from "react";
import { Check, LockKeyhole } from "lucide-react";
import clsx from "clsx";

// A small working ballot on the landing page: choose a candidate, cast the
// example vote, and see what happens to it. Nothing is sent anywhere; the
// names are made up. It shows the one thing members worry about most:
// that nobody can see who they chose.
const CANDIDATES = [
  { id: "a", name: "Grace Muthoni", note: "Treasurer for 4 years" },
  { id: "b", name: "Peter Otieno", note: "Farmer, Nyeri branch" },
  { id: "c", name: "Amina Wanjiru", note: "Teacher, loans committee" },
];

export function ExampleBallot() {
  const name = useId();
  const [choice, setChoice] = useState<string | null>(null);
  const [cast, setCast] = useState(false);
  const sealRef = useRef<HTMLHeadingElement>(null);
  const chosen = CANDIDATES.find((c) => c.id === choice);

  function castVote() {
    setCast(true);
    // Move focus to the result so keyboard and screen-reader users hear it.
    requestAnimationFrame(() => sealRef.current?.focus());
  }

  return (
    <div className="relative mx-auto w-full max-w-sm">
      {/* A second sheet behind, so it reads as a ballot paper. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 translate-x-3 translate-y-3 rotate-2 rounded-md border border-[#c9d2de] bg-white"
      />
      <div className="relative rounded-md border border-[#c9d2de] bg-white p-6 shadow-[0_18px_40px_-24px_rgba(19,40,74,0.45)]">
        <div className="flex items-baseline justify-between gap-3 border-b-2 border-[var(--sevs-navy)] pb-3">
          <p className="text-lg font-bold text-[var(--sevs-navy)]">
            Example ballot
          </p>
          <p className="text-sm text-[#4a5565]">Not a real election</p>
        </div>

        {!cast ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (choice) castVote();
            }}
          >
            <fieldset className="mt-4">
              <legend className="text-base font-bold text-[var(--sevs-navy)]">
                Chairperson
              </legend>
              <p className="text-sm text-[#4a5565]">Choose one candidate.</p>
              <div className="mt-3 space-y-2">
                {CANDIDATES.map((c) => {
                  const on = choice === c.id;
                  return (
                    <label
                      key={c.id}
                      className={clsx(
                        "flex cursor-pointer items-center gap-3 rounded-md border-2 px-3 py-2.5 transition-colors",
                        "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--sevs-navy)]",
                        on
                          ? "border-[var(--sevs-navy)] bg-[#eef2f6]"
                          : "border-[#d5dbe3] hover:border-[#9aa6b5]",
                      )}
                    >
                      <input
                        type="radio"
                        name={name}
                        value={c.id}
                        checked={on}
                        onChange={() => setChoice(c.id)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={clsx(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border-2",
                          on
                            ? "border-[var(--sevs-navy)] bg-[var(--sevs-navy)] text-white"
                            : "border-[#9aa6b5] bg-white",
                        )}
                      >
                        {on && <Check className="h-4 w-4" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-bold text-[#1f2937]">
                          {c.name}
                        </span>
                        <span className="block text-sm text-[#4a5565]">
                          {c.note}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <button
              type="submit"
              disabled={!choice}
              className="mt-5 w-full rounded-md bg-[var(--sevs-navy)] px-4 py-3 text-base font-bold text-white hover:bg-[var(--sevs-navy-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sevs-navy)] disabled:cursor-not-allowed disabled:bg-[#e3e6eb] disabled:text-[#4a5565]"
            >
              {choice
                ? `Cast vote for ${chosen?.name}`
                : "Choose a candidate first"}
            </button>
          </form>
        ) : (
          <div className="flex min-h-[21.5rem] flex-col items-center justify-center pt-5 text-center">
            <div className="ballot-seal flex h-24 w-24 items-center justify-center rounded-full border-4 border-[#0b7a57] text-[#0b7a57]">
              <LockKeyhole className="h-10 w-10" aria-hidden="true" />
            </div>
            <h2
              ref={sealRef}
              tabIndex={-1}
              className="mt-4 text-xl font-bold text-[#0b5e43] focus:outline-none"
            >
              Vote recorded
            </h2>
            <p className="mx-auto mt-2 max-w-[30ch] text-base text-[#374151]">
              In SEVS your choice is locked with encryption and stored without
              your name. No one using SEVS, administrators included, can see who
              you chose.
            </p>
            <button
              type="button"
              onClick={() => {
                setCast(false);
                setChoice(null);
              }}
              className="mt-5 rounded-md border-2 border-[#d5dbe3] px-4 py-2 text-sm font-bold text-[var(--sevs-navy)] hover:border-[#9aa6b5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sevs-navy)]"
            >
              Try the example again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
