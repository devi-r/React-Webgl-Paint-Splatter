import React from "react";
import { FaGithub, FaLinkedin, FaDownload, FaEnvelope } from "react-icons/fa";

const socialMediaLinks = [
  {
    href: "mailto:devi.frontend@gmail.com",
    icon: FaEnvelope,
    label: "Gmail",
    color: "#ffffff",
  },
  {
    href: "https://github.com/devi-r",
    icon: FaGithub,
    label: "GitHub",
    color: "#ffffff",
    target: "_blank",
    rel: "noopener noreferrer",
  },
  {
    href: "https://www.linkedin.com/in/devi-r-06bb94a7/",
    icon: FaLinkedin,
    label: "LinkedIn",
    color: "#ffffff",
    target: "_blank",
    rel: "noopener noreferrer",
  },
  {
    href: "/Devi_R_Senior_Frontend_Engineer_Resume.pdf",
    icon: FaDownload,
    label: "Download Resume",
    color: "#ffffff",
    target: "_blank",
    rel: "noopener noreferrer",
  },
];

export default function SocialMediaIcons() {
  return (
    <div className="social-media-container">
      {socialMediaLinks.map((link, index) => {
        const Icon = link.icon;

        return (
          <a
            key={index}
            href={link.href}
            target={link.target}
            rel={link.rel}
            className="social-media-link"
            title={link.label}
            style={{ "--icon-color": link.color }}
          >
            <Icon className="social-media-icon" />
          </a>
        );
      })}
    </div>
  );
}
