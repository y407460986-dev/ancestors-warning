import { appShellCopy } from './content/app-shell';
import { CertificateReader } from './ui/CertificateReader';

export default function App() {
  return (
    <main className="min-h-screen bg-page px-4 py-10 text-ink sm:px-6 sm:py-16">
      <header className="text-center">
        <h1 className="font-display text-4xl">{appShellCopy.title}</h1>
        <p className="mt-4 font-display text-lg">{appShellCopy.tagline}</p>
      </header>
      <CertificateReader />
    </main>
  );
}
