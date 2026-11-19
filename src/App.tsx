import { appShellCopy } from './content/app-shell';

export default function App() {
  return (
    <main className="min-h-screen bg-amber-50 px-6 py-16 text-stone-900 dark:bg-stone-900 dark:text-amber-50">
      <h1 className="text-center font-serif text-4xl">{appShellCopy.title}</h1>
      <p className="mt-4 text-center font-serif text-lg">{appShellCopy.tagline}</p>
    </main>
  );
}
