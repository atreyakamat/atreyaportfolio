import { Magnetic } from "@atreya/ui/Magnetic";
import { Reveal } from "@atreya/ui/Reveal";
import { contact, intro, site } from "@/data/portfolio";

export function Contact() {
  return (
    <section aria-labelledby="contact-title" className="hero-glow border-t border-white/10 px-5 py-24 md:px-10 md:py-36">
      <div id="contact" className="mx-auto max-w-7xl">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-navy-300">
          <span className="text-lemon-400">§06</span> · Get in touch
        </p>
        <Reveal>
          <h2 id="contact-title" className="mt-8 max-w-5xl font-display text-5xl font-extrabold leading-[0.92] tracking-[-0.04em] text-paper md:text-8xl">
            Got a brand, a site or a campaign in mind? <span className="font-serif font-normal italic text-lemon-400">Let&apos;s talk.</span>
          </h2>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="mt-8 max-w-2xl text-lg leading-relaxed text-navy-300 md:text-xl">
            {intro.closing} I&apos;m open to creative collaborations, website development, digital marketing and other project opportunities.
          </p>
        </Reveal>

        <Reveal delay={0.18}>
          <div className="mt-12 flex flex-wrap gap-3">
            <Magnetic>
              <a
                href={contact.emailHref}
                className="inline-flex items-center gap-3 rounded-full bg-lemon-400 px-7 py-5 font-mono text-xs font-bold uppercase tracking-[0.16em] text-navy-950 transition-transform hover:-translate-y-0.5"
              >
                Email me <span aria-hidden>→</span>
              </a>
            </Magnetic>
            {contact.whatsappHref && (
              <Magnetic>
                <a
                  href={contact.whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-3 rounded-full border border-white/20 px-7 py-5 font-mono text-xs font-bold uppercase tracking-[0.16em] text-paper transition-colors hover:border-lemon-400 hover:text-lemon-400"
                >
                  WhatsApp <span aria-hidden>↗</span>
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </Magnetic>
            )}
            <Magnetic>
              <a
                href={site.driveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-3 rounded-full border border-white/20 px-7 py-5 font-mono text-xs font-bold uppercase tracking-[0.16em] text-paper transition-colors hover:border-lemon-400 hover:text-lemon-400"
              >
                Creative portfolio <span aria-hidden>↗</span>
                <span className="sr-only">(opens Google Drive in a new tab)</span>
              </a>
            </Magnetic>
          </div>
          <p className="mt-6 font-mono text-xs text-navy-300">{contact.email}</p>
        </Reveal>
      </div>
    </section>
  );
}
