"use client";

import Link from "next/link";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import { useAuth } from "@/contexts/AuthContext";
import { ExampleBallot } from "@/components/landing/ExampleBallot";

// The public front page at "/". It explains SEVS to SACCO members in plain
// words and sends them to register or log in. Set in Atkinson Hyperlegible,
// a typeface designed for readers with low vision, because many members
// are older and read on small phones.
const STEPS = [
  {
    title: "Register once",
    body: "Use the membership number and email address your SACCO has on record. If they match, you choose a password and you're in.",
  },
  {
    title: "Meet the candidates",
    body: "When an election is announced, read about everyone standing for each position. You can apply to stand yourself.",
  },
  {
    title: "Vote while voting is open",
    body: "Choose one candidate per position and confirm. You can vote once in each election, from any phone or computer.",
  },
  {
    title: "See the results",
    body: "Results appear here as soon as they are published, with the number of votes each candidate received.",
  },
];

const TRUST = [
  {
    title: "Nobody can see how you voted",
    body: "Your choices are encrypted and kept apart from your name. SEVS records that you voted, never who you chose.",
  },
  {
    title: "No official acts alone",
    body: "Opening voting, changing dates, cancelling and publishing results each need approval from other officials first.",
  },
  {
    title: "Every action leaves a trace",
    body: "Each step officials take is written to a record that shows any later change. Auditors check it independently.",
  },
];

const linkFocus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sevs-navy)]";

export function LandingPage() {
  const { status, user } = useAuth();
  const signedIn = status === "authenticated" && !!user;

  return (
    <div
      style={{ fontFamily: "'Atkinson Hyperlegible', system-ui, sans-serif" }}
      className="text-[#1f2937]"
    >
      {/* Hero: what this is, and a ballot to try */}
      <section aria-labelledby="hero-heading" className="bg-[#eef2f6]">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-14 md:grid-cols-[1.1fr_1fr] md:px-10 md:py-20">
          <div>
            <h1
              id="hero-heading"
              className="max-w-[16ch] text-[2.5rem] font-bold leading-[1.08] tracking-[-0.01em] text-[var(--sevs-navy)] sm:text-[3.25rem]"
            >
              Elect your SACCO&apos;s leaders from your phone.
            </h1>
            <p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-[#374151]">
              SEVS runs your SACCO&apos;s elections online. You vote in secret,
              and every step the officials take is recorded so it can be
              checked.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {signedIn ? (
                <Link
                  href="/dashboard"
                  className={`rounded-md bg-[var(--sevs-navy)] px-6 py-3 text-base font-bold text-white hover:bg-[var(--sevs-navy-hover)] ${linkFocus}`}
                >
                  Open your dashboard
                </Link>
              ) : (
                <>
                  <Link
                    href="/register"
                    className={`rounded-md bg-[var(--sevs-navy)] px-6 py-3 text-base font-bold text-white hover:bg-[var(--sevs-navy-hover)] ${linkFocus}`}
                  >
                    Register to vote
                  </Link>
                  <Link
                    href="/login"
                    className={`rounded-md border-2 border-[var(--sevs-navy)] px-6 py-2.5 text-base font-bold text-[var(--sevs-navy)] hover:bg-white ${linkFocus}`}
                  >
                    Log in
                  </Link>
                </>
              )}
            </div>
            {!signedIn && (
              <p className="mt-4 text-sm text-[#4a5565]">
                Already registered? Log in with the email and password you
                chose.
              </p>
            )}
          </div>
          <ExampleBallot />
        </div>
      </section>

      {/* How it works: a real sequence, so it is numbered */}
      <section aria-labelledby="how-heading" className="bg-white">
        <div className="mx-auto max-w-6xl px-6 py-16 md:px-10">
          <h2
            id="how-heading"
            className="text-[1.75rem] font-bold leading-tight text-[var(--sevs-navy)]"
          >
            How voting works
          </h2>
          <ol className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li
                key={s.title}
                className="border-t-2 border-[var(--sevs-navy)] pt-4"
              >
                <span
                  aria-hidden="true"
                  className="text-[2rem] font-bold leading-none text-[#9aa6b5]"
                >
                  {i + 1}
                </span>
                <h3 className="mt-2 text-lg font-bold text-[var(--sevs-navy)]">
                  {s.title}
                </h3>
                <p className="mt-1.5 max-w-[34ch] leading-relaxed text-[#374151]">
                  {s.body}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Why the result can be trusted */}
      <section
        aria-labelledby="trust-heading"
        className="bg-[var(--sevs-navy)] text-white"
      >
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 md:grid-cols-[1fr_2fr] md:px-10">
          <div>
            <h2
              id="trust-heading"
              className="text-[1.75rem] font-bold leading-tight"
            >
              Why you can trust the result
            </h2>
            <p className="mt-3 max-w-[34ch] leading-relaxed text-[#c9d4e3]">
              An election is only as good as members&apos; confidence in it.
              SEVS is built so that confidence can be checked, not just asked
              for.
            </p>
          </div>
          <dl className="divide-y divide-white/20 border-y border-white/20">
            {TRUST.map((t) => (
              <div
                key={t.title}
                className="grid gap-1 py-5 sm:grid-cols-[14rem_1fr] sm:gap-8"
              >
                <dt className="text-lg font-bold">{t.title}</dt>
                <dd className="max-w-[52ch] leading-relaxed text-[#dbe3ee]">
                  {t.body}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Staff, help, footer */}
      <section aria-labelledby="staff-heading" className="bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-6 py-12 md:px-10">
          <div className="max-w-[60ch]">
            <h2
              id="staff-heading"
              className="text-xl font-bold text-[var(--sevs-navy)]"
            >
              Election officers, administrators and auditors
            </h2>
            <p className="mt-1.5 leading-relaxed text-[#374151]">
              Staff accounts are created by an administrator. Log in with your
              email, password and the code from your authenticator app.
            </p>
          </div>
          {!signedIn && (
            <Link
              href="/login"
              className={`rounded-md border-2 border-[var(--sevs-navy)] px-5 py-2.5 font-bold text-[var(--sevs-navy)] hover:bg-[#eef2f6] ${linkFocus}`}
            >
              Staff log in
            </Link>
          )}
        </div>
      </section>

      <footer className="border-t border-[var(--sevs-border)] bg-[#eef2f6]">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-6 py-8 text-sm text-[#4a5565] md:px-10">
          <p>SEVS, the SACCO Electronic Voting System.</p>
          <p>
            Can&apos;t register? Check with your SACCO office that your
            membership number and email are up to date.
          </p>
        </div>
      </footer>
    </div>
  );
}
