import ColorSplatter from "../colorSplatter/ColorSplatter";
import AboutContent from "./AboutContent";
import "./about.css";

export default function About() {
  return (
    <main className="about-main">
      <ColorSplatter>
        <AboutContent />
      </ColorSplatter>
    </main>
  );
}
