import { Hero } from "@/components/Hero";
import { Disciplines } from "@/components/Disciplines";
import { About } from "@/components/About";
import { Services } from "@/components/Services";
import { SelectedWork } from "@/components/SelectedWork";
import { DriveBand } from "@/components/DriveBand";
import { Collaborations } from "@/components/Collaborations";
import { Contact } from "@/components/Contact";

export default function Home() {
  return (
    <>
      <Hero />
      <Disciplines />
      <About />
      <Services />
      <SelectedWork />
      <DriveBand />
      <Collaborations />
      <Contact />
    </>
  );
}
