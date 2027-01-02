import type { Metadata } from "next";
import { WorkHero, WorkList, WorkSection, logItems } from "@/components/WorkIndex";
import { buildLogs } from "@/data/buildLogs";
import { caseStudies } from "@/data/caseStudies";
import { allProjects, personalInfo } from "@/data/portfolio";
import { graph, personLd } from "@/lib/jsonld";

const title = "Tech Portfolio: Software, Apps & Websites | Atreya Kamat, Goa";
const description =
  "Software, mobile apps, internal tools and websites I have built in Goa: case studies, live products and honest build logs of what worked and what did not.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/tech/" },
  openGraph: { type: "website", url: "/tech/", title, description, locale: "en_IN", images: [{ url: "/og/projects.png" }] },
};

export default function TechPage() {
  const site = personalInfo.siteUrl;
  const pageLd = {
    "@type": "CollectionPage",
    "@id": `${site}/tech/#page`,
    url: `${site}/tech/`,
    name: title,
    description,
    about: { "@id": `${site}/#person` },
    hasPart: [
      ...caseStudies.map((c) => ({ "@type": "Article", name: c.seoTitle, url: `${site}/work/${c.slug}/` })),
      ...allProjects.map((p) => ({ "@type": "CreativeWork", name: p.title, url: `${site}/projects/${p.slug}/` })),
    ],
  };

  return (
    <div className="px-5 pb-28 pt-32 md:px-10 md:pt-40">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: graph(personLd, pageLd) }} />
      <WorkHero
        kicker="Portfolio · Tech"
        title={
          <>
            Software, apps and websites, <span className="font-serif font-normal italic text-lemon-400">built and shipped</span>.
          </>
        }
        lead="Custom software, mobile apps, internal tools and websites for businesses in Goa and beyond. Each one starts from a real problem."
        switchHref="/creative/"
        switchLabel="See creative work"
      />

      <WorkSection id="case-studies" label="Case studies" title="Client work, start to finish">
        <WorkList
          items={caseStudies.map((c) => ({
            key: c.slug,
            name: c.title,
            desc: c.summary,
            tag: c.kind,
            href: `/work/${c.slug}/`,
          }))}
        />
      </WorkSection>

      <WorkSection id="products" label="Products and builds" title="Things I built and run">
        <WorkList
          items={allProjects.map((p) => ({
            key: p.slug,
            name: p.title,
            desc: p.triad.problem,
            tag: p.category,
            href: `/projects/${p.slug}/`,
          }))}
        />
      </WorkSection>

      <WorkSection id="build-logs" label="Build logs" title="What went right, what went wrong">
        <WorkList items={logItems(buildLogs.filter((l) => l.side === "tech"))} />
      </WorkSection>
    </div>
  );
}
