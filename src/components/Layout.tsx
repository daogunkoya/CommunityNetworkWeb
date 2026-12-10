import { TopHeader } from './TopHeader';
import { Footer } from './Footer';

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-white dark:bg-gray-900 flex flex-col">
      <TopHeader />
      <main id="main-content" className="relative flex-1">
        {children}
      </main>
      <Footer />
    </div>
  );
}
