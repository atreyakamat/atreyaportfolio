import type { Metadata } from "next";
import { WorkHero, WorkList, WorkSection, logItems } from "@/components/WorkIndex";
import { buildLogs } from "@/data/buildLogs";
import {
  collaborations,
  creativeDriveUrl,
  creativeIntro,
  creativeServices,
  creativeWork,
  homeDiningResults,
} from "@/data/creative";
import { personalInfo } from "@/data/portfolio";
import { graph, personLd } from "@/lib/jsonld";

const title = "Creative Portfolio: Reels, Social Media & Design | Atreya Kamat, Goa";
const description =
  "Reels, social media, brand design and small-business websites by Atreya Kamat in Goa, with client work through Saltwater Studios.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/creative/" },
  openGraph: { type: "website", url: "/creative/", title, description, locale: "en_IN" },
};

export default function CreativePage() {
  const site = personalInfo.siteUrl;
  const pageLd = {
    "@type": "CollectionPage",
    "@id": `${site}/creative/#page`,
    url: `${site}/creative/`,
    name: title,
    description,
    about: { "@id": `${site}/#person` },
  };

  return (
    <div className="px-5 pb-28 pt-32 md:px-10 md:pt-40">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: graph(personLd, pageLd) }} />
      <WorkHero
        kicker="Portfolio · Creative"
        title={
          <>
            Reels, social media and design <span className="font-serif font-normal italic text-lemon-400">people remember</span>.
          </>
        }
        lead={creativeIntro}
        switchHref="/tech/"
        switchLabel="See tech work"
      />

      <WorkSection id="what" label="What I do" title="Creative work for brands and businesses">
        <ul className="grid gap-3 md:grid-cols-2">
          {creativeServices.map((s) => (
            <li key={s.title} className="rounded-2xl border border-white/10 bg-navy-800/60 p-6">
              <h3 className="font-display text-xl font-bold text-paper">{s.title}</h3>
              <p className="mt-2 text-navy-300">{s.desc}</p>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-navy-300">
          Hire the studio at{" "}
          <a href={personalInfo.studioUrl} className="text-lemon-400 underline underline-offset-4 hover:text-lemon-300">
            Saltwater Studios
          </a>
          , or see the{" "}
          <a href={creativeDriveUrl} target="_blank" rel="noopener noreferrer" className="text-lemon-400 underline underline-offset-4 hover:text-lemon-300">
            full design and reel folder
          </a>
          .
        </p>
      </WorkSection>

      <WorkSection id="work" label="Selected work" title="Reels, brands and sites">
        {homeDiningResults && (
          <dl className="mb-10 grid max-w-3xl grid-cols-2 gap-3 md:grid-cols-4">
            {homeDiningResults.map((r) => (
              <div key={r.label} className="rounded-xl border border-white/10 p-4">
                <dt className="font-mono text-[11px] uppercase tracking-[0.18em] text-navy-300">{r.label}</dt>
                <dd className="mt-1 font-display text-2xl font-bold text-lemon-400">{r.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <WorkList
          items={creativeWork.map((w) => ({
            key: w.name,
            name: w.name,
            desc: w.desc,
            tag: w.kind,
            href: w.url,
            external: true,
          }))}
        />
        <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.18em] text-navy-300">
          Collaborations:{" "}
          {collaborations.map((c, i) => (
            <span key={c.handle}>
              <a href={`https://www.instagram.com/${c.handle}/`} target="_blank" rel="noopener noreferrer" className="text-paper hover:text-lemon-400">
                @{c.handle}
              </a>
              {c.ongoing ? " (ongoing)" : ""}
              {i < collaborations.length - 1 ? " · " : ""}
            </span>
          ))}
        </p>
      </WorkSection>

      <WorkSection id="build-logs" label="Build logs" title="How the creative projects went">
        <WorkList items={logItems(buildLogs.filter((l) => l.side === "creative"))} />
      </WorkSection>
    </div>
  );
}
