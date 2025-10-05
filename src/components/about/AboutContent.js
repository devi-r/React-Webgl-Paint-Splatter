import SocialMediaIcons from "./SocialMediaIcons";

export default function AboutContent({ ...props }) {
  return (
    <div className="about-content-container" {...props}>
      <div className="about-container">
        <div className="about-text-left">
          <h1 className="about-title">The illusion of simplicity.</h1>
          <div className="about-content-spacing">
            <p className="about-name">Devi R</p>
            <p className="about-role">Senior Frontend Engineer</p>
          </div>
        </div>
        <SocialMediaIcons />
      </div>
    </div>
  );
}
