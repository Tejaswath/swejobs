import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";
import { formatDescriptionParagraphs, parseJobDescriptionSections } from "@/lib/jobDescription";

/** Company background that most readers skip; kept one click away instead of in the reading flow. */
const BOILERPLATE_TITLE = /^(about us|om oss|om företaget|who we are|vilka vi är|our company)\b/i;

type Block = { kind: "p"; text: string } | { kind: "ul"; items: string[] };

function toBlocks(body: string): Block[] {
  const blocks: Block[] = [];
  for (const paragraph of formatDescriptionParagraphs(body)) {
    if (paragraph.startsWith("•")) {
      const item = paragraph.replace(/^•\s*/, "");
      const last = blocks[blocks.length - 1];
      if (last?.kind === "ul") last.items.push(item);
      else blocks.push({ kind: "ul", items: [item] });
    } else {
      blocks.push({ kind: "p", text: paragraph });
    }
  }
  return blocks;
}

function sentenceCase(title: string): string {
  const trimmed = title.replace(/[:\s–-]+$/, "").trim();
  if (trimmed !== trimmed.toUpperCase()) return trimmed;
  const lower = trimmed.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function SectionBody({ body }: { body: string }) {
  return (
    <div className="space-y-3">
      {toBlocks(body).map((block, index) =>
        block.kind === "ul" ? (
          <ul key={index} className="list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex}>{item}</li>
            ))}
          </ul>
        ) : (
          <p key={index}>{block.text}</p>
        ),
      )}
    </div>
  );
}

export function JobDescriptionPanel({
  description,
  className,
}: {
  description: string | null | undefined;
  className?: string;
}) {
  const [showBoilerplate, setShowBoilerplate] = useState(false);
  const sections = parseJobDescriptionSections(description);
  if (sections.length === 0) {
    return <p className="text-sm text-muted-foreground">No description available.</p>;
  }

  const main = sections.filter((section) => !section.title || !BOILERPLATE_TITLE.test(section.title.trim()));
  const boilerplate = sections.filter((section) => section.title && BOILERPLATE_TITLE.test(section.title.trim()));

  return (
    <div className={cn("max-w-[68ch] space-y-6 break-words text-prose text-foreground/90", className)}>
      {main.map((section, index) => (
        <section key={`${section.title ?? "intro"}-${index}`} className="space-y-2">
          {section.title ? <h4 className="text-heading text-foreground">{sentenceCase(section.title)}</h4> : null}
          <SectionBody body={section.body} />
        </section>
      ))}
      {boilerplate.length > 0 ? (
        <section className="border-t border-border pt-4">
          <button
            type="button"
            aria-expanded={showBoilerplate}
            onClick={() => setShowBoilerplate((value) => !value)}
            className="flex items-center gap-1 rounded-md text-meta font-medium text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            About the company
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showBoilerplate && "rotate-180")} />
          </button>
          {showBoilerplate ? (
            <div className="mt-3 space-y-4 text-muted-foreground">
              {boilerplate.map((section, index) => (
                <SectionBody key={index} body={section.body} />
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
