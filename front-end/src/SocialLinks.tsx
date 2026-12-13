import { Facebook, Instagram, Youtube } from 'lucide-react';

const socialProfiles = [
  { name: 'Instagram', url: '#', Icon: Instagram },
  { name: 'Facebook', url: '#', Icon: Facebook },
  { name: 'YouTube', url: '#', Icon: Youtube },
  { name: 'X', url: '#', Icon: null },
] as const;

export default function SocialLinks() {
  return <nav className="footer-socials" aria-label="Redes sociais do TryhardQuiz">
    {socialProfiles.map(({ name, url, Icon }) => <a
      className="footer-social-link"
      key={name}
      href={url}
      aria-label={`${name} do TryhardQuiz`}
      title={name}
    >
      {Icon ? <Icon size={18} aria-hidden="true" /> : <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 4 19 20M19 4 5 20" /></svg>}
    </a>)}
  </nav>;
}
