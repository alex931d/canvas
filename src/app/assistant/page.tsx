import type { Metadata } from "next";
import Link from "next/link";
import { CanvasCta, Faq, refLink, ReferenceShell, RefSection } from "@/components/reference/page-shell";

export const metadata: Metadata = {
  title: "Use AI assistant with Studiables: setup and how to use it",
  description:
    "Connect AI assistant to your Studiables canvas with the assistant plugin or the MCP server for desktop assistants. AI assistant then draws typeset equations, chemistry, graphs, notes, diagrams and slides straight onto your drawings.",
  alternates: { canonical: "/assistant" },
};

const PLUGIN = "/plugin marketplace add alex931d/canvas\n/plugin install studiables@studiables";
const ASSISTANT_CODE =
  "assistant mcp add --env STUDIABLES_TOKEN=stb_your_token --env STUDIABLES_URL=https://studiables.com --scope user studiables -- npx -y github:alex931d/canvas#mcp";
const DESKTOP = JSON.stringify(
  {
    mcpServers: {
      studiables: {
        command: "npx",
        args: ["-y", "github:alex931d/canvas#mcp"],
        env: { STUDIABLES_TOKEN: "stb_your_token", STUDIABLES_URL: "https://studiables.com" },
      },
    },
  },
  null,
  2,
);

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto ink-island border border-white/10 rounded-lg bg-grey-900 px-4 py-3 font-mono text-sm leading-relaxed whitespace-pre text-white">
      {children}
    </pre>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-green text-base font-bold text-white"
      >
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <h3 className="pt-1 text-xl font-bold tracking-[-0.01em]">{title}</h3>
        {children}
      </div>
    </li>
  );
}

const TOOLS = [
  ["list_drawings", "Finds your drawings and the ones shared with you."],
  ["create_drawing", "Makes a new drawing in your account."],
  ["read_drawing", "Reads what's on a drawing, so AI assistant can add to it or change it."],
  ["add_to_drawing", "Puts text, equations, chemistry, graphs, notes, shapes, arrows, to-do boards and slides on a drawing."],
  ["update_elements", "Moves things, or changes their text, equation, color or size."],
  ["delete_elements", "Removes things, only when you ask."],
] as const;

const PROMPTS = [
  "Make a drawing called Quadratics and work through solving x² − 5x + 6 = 0, with a graph of the parabola.",
  "On my Chemistry drawing, balance the combustion of propane and add a note on why the coefficients change.",
  "Make three slides introducing Newton's laws, one law per slide, each with an equation and a diagram.",
  "Read my Revision drawing and add a to-do board for the topics I haven't covered yet.",
];

export default function AI assistantSetupPage() {
  return (
    <ReferenceShell
      title="Use AI assistant with Studiables"
      cover="night"
      icon="🤖"
      intro="Connect AI assistant to your Studiables account and ask it to explain something: it puts typeset equations, chemistry, graphs, notes and diagrams straight onto your drawing. If the drawing is open, you watch them appear."
    >
      <RefSection id="need" title="What you need">
        <ul>
          <li>
            A Studiables membership.{" "}
            <Link href="/pricing" className={refLink}>
              See the membership
            </Link>
            .
          </li>
          <li>
            coding assistants or the desktop assistants app, and{" "}
            <a href="https://nodejs.org" className={refLink} rel="noreferrer" target="_blank">
              Node.js
            </a>{" "}
            18 or later on your computer.
          </li>
        </ul>
      </RefSection>

      <RefSection id="setup" title="Set it up">
        <ol className="list-none! space-y-10 pl-0!">
          <Step n={1} title="Make an API token">
            <p>
              On Studiables, open{" "}
              <Link href="/settings#api" className={refLink}>
                Settings › API and AI assistant
              </Link>
              , give the token a name like &ldquo;coding assistants&rdquo;, and select <strong>Make token</strong>. It starts
              with <code className="font-mono">stb_</code> and is shown only once, already filled into the setup lines
              there, so copy them from that page.
            </p>
          </Step>

          <Step n={2} title="Add Studiables to AI assistant">
            <p>
              <strong>assistant plugin (recommended).</strong> Run these in coding assistants, one at a time. It asks for
              your token when you enable the plugin and keeps it in your system&rsquo;s secure storage. The plugin also
              teaches AI assistant to lay out good study notes.
            </p>
            <Code>{PLUGIN}</Code>
            <p>
              <strong>coding assistants without the plugin.</strong> Run this in a terminal, with your token:
            </p>
            <Code>{ASSISTANT_CODE}</Code>
            <p>
              <strong>desktop assistants.</strong> Open Settings › Developer › Edit Config, add this to{" "}
              <code className="font-mono">mcp.json</code> with your token, then quit and reopen
              desktop assistants:
            </p>
            <Code>{DESKTOP}</Code>
          </Step>

          <Step n={3} title="Ask AI assistant to draw">
            <p>
              Ask in plain words. In coding assistants with the plugin you can also run{" "}
              <code className="font-mono">/studiables:draw</code> followed by a topic. AI assistant shares the
              drawing&rsquo;s link when it&rsquo;s done.
            </p>
            <ul>
              {PROMPTS.map((p) => (
                <li key={p}>&ldquo;{p}&rdquo;</li>
              ))}
            </ul>
          </Step>
        </ol>
      </RefSection>

      <RefSection id="tools" title="What AI assistant can do" wide>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-left">
            <thead className="text-sm text-grey-500">
              <tr className="border-b border-grey-100">
                <th className="py-2 pr-6 font-semibold">Tool</th>
                <th className="py-2 font-semibold">What it does</th>
              </tr>
            </thead>
            <tbody>
              {TOOLS.map(([name, text]) => (
                <tr key={name} className="border-b border-grey-100 last:border-0">
                  <td className="py-2.5 pr-6 font-mono text-sm whitespace-nowrap">{name}</td>
                  <td className="py-2.5">{text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="max-w-[68ch]">
          AI assistant can only reach drawings you can. On a drawing shared with you as view only, it can read but not
          change anything.
        </p>
      </RefSection>

      <RefSection id="safe" title="Keeping your token safe">
        <ul>
          <li>A token can read and change every drawing you can, so treat it like a password.</li>
          <li>Make one token per app, so you can revoke one without affecting the others.</li>
          <li>
            If a token leaks, revoke it in Settings › API and AI assistant. It stops working at once. Studiables stores only
            a scrambled copy, so it can&rsquo;t show you a token again; make a new one instead.
          </li>
        </ul>
      </RefSection>

      <RefSection id="faq" title="If something goes wrong">
        <Faq
          items={[
            {
              q: "AI assistant says the token isn't valid",
              a: "It was revoked or mistyped. Make a new one in Settings and update it: in the plugin with /plugin configure studiables@studiables, otherwise in your coding assistants command or Desktop config.",
            },
            {
              q: "AI assistant says the membership has ended",
              a: "The API only works for members. Rejoin on the membership page and the same token works again.",
            },
            {
              q: "desktop assistants doesn't show the Studiables tools",
              a: "Check that node --version in a terminal says 18 or later, and that the config file is valid JSON. Then quit desktop assistants fully and reopen it.",
            },
            {
              q: "Nothing appears on my open drawing",
              a: "Check AI assistant used the drawing you have open: ask it to list your drawings. Items go below what's already there, so scroll down or zoom out.",
            },
            {
              q: "Can I call the API myself?",
              a: "Yes. The same token works with the REST API; the README on the mcp branch of github.com/alex931d/canvas lists the endpoints with examples.",
            },
          ]}
        />
      </RefSection>

      <CanvasCta>
        You can also work on your own, without AI assistant: draw by hand, typeset equations and graph functions on an
        infinite canvas. Free in your browser, no account needed.
      </CanvasCta>
    </ReferenceShell>
  );
}
